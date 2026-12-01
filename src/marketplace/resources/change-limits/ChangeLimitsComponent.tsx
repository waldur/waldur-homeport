import { get } from 'es-toolkit/compat';
import React from 'react';
import { useFormState } from 'react-final-form';

import { Card, FormText } from 'waldur-ui';

import { formatDate, parseCalendarDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import {
  getComponentsByType,
  getDerivedComponents,
  getDerivedLimitInputs,
  getPairedFormulaKeys,
} from '@/marketplace/common/derivedLimits';
import { useSyncDerivedLimits } from '@/marketplace/common/useSyncDerivedLimits';
import { SimpleTable } from '@/table/SimpleTable';
import { useUser } from '@/workspace/hooks';

import { getLimitColumns, LimitTableRow } from './ComponentRow';
import { useLimitChangeEstimate } from './useLimitChangeEstimate';
import {
  applyLimitChangeEstimate,
  applyLimitFloors,
  FetchedData,
  getIncreaseOnlyFloors,
  getLimitChangeData,
  getRemainingCalendarMonths,
  mayLowerIncreaseOnlyLimits,
} from './utils';

interface ChangeLimitsComponentProps {
  data: FetchedData;
  orderCanBeApproved: boolean;
  /** For nested fields */
  parentName?: string;
  /**
   * The formula inputs to derive limits from, when they are being changed;
   * by default the resource's current ones.
   */
  inputs?: Record<string, unknown>;
  /** Show the limits without inputs: a preview of what `inputs` derive. */
  readOnly?: boolean;
  /**
   * Price a prepaid change as the backend bills a plain limit change. Off in
   * a renewal, which quotes the change with its extension itself.
   */
  quotePrepaidChange?: boolean;
}

export const ChangeLimitsComponent: React.FC<ChangeLimitsComponentProps> = ({
  data,
  orderCanBeApproved,
  parentName,
  inputs,
  readOnly,
  quotePrepaidChange = true,
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const user = useUser();
  const limitsName = parentName ? `${parentName}.limits` : 'limits';
  const options = data.offering.options?.options;
  const derivedTypes = React.useMemo(
    () => getDerivedComponents(options),
    [options],
  );
  const components = React.useMemo(
    () => getComponentsByType(data.offering.components),
    [data.offering],
  );
  // Only a formula paired with a resource option can be changed after
  // ordering; without one the hint would point at nothing.
  const hasPairedOption = getPairedFormulaKeys(data.offering).length > 0;
  const formLimits = get(values, limitsName);
  // A preview has no inputs of its own: what it does not derive stays as is.
  const newLimits = React.useMemo(
    () => (readOnly ? { ...data.limits, ...formLimits } : formLimits || {}),
    [readOnly, data.limits, formLimits],
  );
  const currentInputs = React.useMemo(
    () => getDerivedLimitInputs(data.resource, data.offering),
    [data.resource, data.offering],
  );
  // The server recalculates derived limits from the resource's current inputs;
  // doing the same here keeps the difference and price honest.
  useSyncDerivedLimits({
    options,
    attributes: inputs ?? currentInputs,
    limits: newLimits,
    components,
    fallback: data.limits,
    name: limitsName,
  });
  const baseLimitChangeData = React.useMemo(
    () =>
      getLimitChangeData(
        data.plan,
        data.offering,
        newLimits,
        data.limits,
        data.usages,
        orderCanBeApproved,
        data.concealBillingInfo,
        data.resource.end_date,
      ),
    [data, newLimits, orderCanBeApproved],
  );
  // A prepaid change is charged by the backend's quote: the difference for
  // the months left, with the allocation's volume discount.
  const prepaidChanged =
    quotePrepaidChange &&
    baseLimitChangeData.components.some(
      (component) =>
        component.chargeMode === 'prepaid' && component.changedLimit !== 0,
    );
  const serializedLimits = React.useMemo(
    () => (data.limitSerializer ? data.limitSerializer(newLimits) : newLimits),
    [data.limitSerializer, newLimits],
  );
  const { data: estimate } = useLimitChangeEstimate(
    data.resource.uuid,
    serializedLimits,
    prepaidChanged &&
      Boolean(data.resource.end_date) &&
      !baseLimitChangeData.shouldConcealPrices,
  );
  const limitChangeData = React.useMemo(
    () =>
      !quotePrepaidChange
        ? baseLimitChangeData
        : applyLimitChangeEstimate(
            baseLimitChangeData,
            prepaidChanged ? estimate : undefined,
            data.resource.end_date
              ? getRemainingCalendarMonths(data.resource.end_date)
              : 0,
          ),
    [
      quotePrepaidChange,
      baseLimitChangeData,
      prepaidChanged,
      estimate,
      data.resource.end_date,
    ],
  );
  const movedEndDate =
    prepaidChanged &&
    estimate?.new_end_date &&
    estimate.end_date &&
    estimate.new_end_date !== estimate.end_date
      ? estimate.new_end_date
      : null;

  // A limit its provider allows only to grow cannot go below the current one,
  // unless the user is the provider or staff, whom the server lets lower it.
  const mayLower = mayLowerIncreaseOnlyLimits(user, data.resource);
  const floors = React.useMemo(
    () =>
      mayLower
        ? {}
        : getIncreaseOnlyFloors(data.offering, data.plan, data.limits),
    [mayLower, data.offering, data.plan, data.limits],
  );
  const offeringLimits = React.useMemo(
    () => applyLimitFloors(data.offeringLimits, floors),
    [data.offeringLimits, floors],
  );
  const increaseOnlyTypes = React.useMemo(
    () => new Set(Object.keys(floors)),
    [floors],
  );

  const columns = React.useMemo(
    () =>
      getLimitColumns({
        shouldConcealPrices: limitChangeData.shouldConcealPrices,
        limits: offeringLimits,
        parentName,
        derivedTypes,
        increaseOnlyTypes,
        readOnly,
        prepaidCharge: quotePrepaidChange,
      }),
    [
      limitChangeData.shouldConcealPrices,
      quotePrepaidChange,
      offeringLimits,
      parentName,
      derivedTypes,
      increaseOnlyTypes,
      readOnly,
    ],
  );
  const rows: LimitTableRow[] = [
    ...limitChangeData.components.map((component) => ({
      uuid: component.type,
      component,
    })),
    ...(limitChangeData.shouldConcealPrices
      ? []
      : limitChangeData.periodTotals.map((total) => ({
          uuid: `total-${total.chargeMode}`,
          total,
        }))),
  ];

  return (
    <div>
      {!readOnly && hasPairedOption ? (
        <p className="text-quaternary">
          {translate(
            'Limits calculated from the options follow them: change an option on the Options tab to change them.',
          )}
        </p>
      ) : null}
      {data.plan ? (
        <p>
          <strong>{translate('Current plan')}</strong>: {data.plan.name}
        </p>
      ) : (
        <p>{translate('Resource does not have any plan.')}</p>
      )}
      {/* Shares the block with the plan line above, so it carries a border. */}
      <Card variant="table" bordered>
        <SimpleTable<LimitTableRow> columns={columns} rows={rows} />
      </Card>
      {movedEndDate ? (
        <FormText as="p" variant="muted" className="mt-2">
          {translate(
            'The value already paid lasts longer at the lower limit, so the end date moves to {date}.',
            { date: formatDate(parseCalendarDate(movedEndDate)) },
          )}
        </FormText>
      ) : null}
    </div>
  );
};
