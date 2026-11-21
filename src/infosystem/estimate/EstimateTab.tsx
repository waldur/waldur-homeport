import { CalculatorIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import { FC, useCallback, useMemo, useRef, useState } from 'react';
import {
  Estimate,
  EstimateLine,
  EstimateNotEstimated,
  EstimateOneOffLine,
  Infosystem,
  infosystemsEstimate,
} from 'waldur-js-client';

import {
  AlertItem,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  StatCardGrid,
} from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

import {
  useBoundResources,
  useCurrentCost,
  usePlannedComponents,
} from '../hooks';
import {
  ChangeRow,
  getChangeRowProblem,
  getEstimateErrorMessages,
  getEstimateRefusal,
  getTotalLabels,
  toEstimateChange,
} from '../utils';

import { ChangeRowEditor } from './ChangeRowEditor';

const signed = (value: string | number) => defaultCurrency(value, false, true);

const differenceTone = (value: string) => {
  const number = Number(value);
  if (number > 0) return 'danger' as const;
  if (number < 0) return 'success' as const;
  return undefined;
};

const EstimateResult: FC<{ estimate: Estimate }> = ({ estimate }) => {
  const lineColumns = useMemo<Column<EstimateLine>[]>(
    () => [
      { title: translate('Resource'), render: ({ row }) => row.resource_name },
      {
        title: translate('Component'),
        render: ({ row }) =>
          row.is_discount
            ? translate('{component} (discount)', {
                component: row.component_type,
              })
            : row.component_type,
      },
      {
        title: translate('Current'),
        render: ({ row }) => defaultCurrency(row.current),
      },
      {
        title: translate('Changed'),
        render: ({ row }) => defaultCurrency(row.changed),
      },
      {
        title: translate('Difference'),
        render: ({ row }) => signed(row.difference),
      },
    ],
    [],
  );
  const oneOffColumns = useMemo<Column<EstimateOneOffLine>[]>(
    () => [
      { title: translate('Resource'), render: ({ row }) => row.resource_name },
      {
        title: translate('Component'),
        render: ({ row }) => row.component_type,
      },
      {
        title: translate('Price'),
        render: ({ row }) => defaultCurrency(row.price),
      },
    ],
    [],
  );
  const notEstimatedColumns = useMemo<
    Array<Column<EstimateNotEstimated> & { isPrice?: boolean }>
  >(
    () => [
      { title: translate('Resource'), render: ({ row }) => row.resource_name },
      {
        title: translate('Component'),
        render: ({ row }) => row.component_type,
      },
      {
        title: translate('Unit price'),
        render: ({ row }) => defaultCurrency(row.unit_price),
        isPrice: true,
      },
      { title: translate('Reason'), render: ({ row }) => row.reason },
    ],
    [],
  );
  const changedLines = estimate.lines.filter(
    (line) => Number(line.difference) !== 0,
  );
  const concealed = isFeatureVisible(MarketplaceFeatures.conceal_prices);
  const hasUnknown = estimate.not_estimated.length > 0;
  const labels = getTotalLabels(hasUnknown);

  const notEstimated = hasUnknown && (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle as="div" className="mb-0">
          {translate('Not estimated')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <SimpleTable<EstimateNotEstimated>
          columns={
            concealed
              ? notEstimatedColumns.filter((column) => !column.isPrice)
              : notEstimatedColumns
          }
          rows={estimate.not_estimated}
        />
      </CardContent>
    </Card>
  );

  if (concealed) {
    return (
      <>
        <AlertItem
          variant="info"
          type="floating"
          className="mb-4"
          title={translate('Prices are hidden on this portal.')}
        />
        {notEstimated}
      </>
    );
  }

  // A project member is shown the lines of their projects only, without the
  // organization's totals, and the infosystem's cost only when all of its
  // resources are in their projects.
  const totals = [
    estimate.monthly && {
      label: labels.monthly,
      value: signed(estimate.monthly.difference),
      tone: differenceTone(estimate.monthly.difference),
      footer: translate('{current} now, {changed} after the change', {
        current: defaultCurrency(estimate.monthly.current),
        changed: defaultCurrency(estimate.monthly.changed),
      }),
    },
    estimate.yearly && {
      label: labels.yearly,
      value: signed(estimate.yearly.difference),
      tone: differenceTone(estimate.yearly.difference),
      footer: translate('{current} now, {changed} after the change', {
        current: defaultCurrency(estimate.yearly.current),
        changed: defaultCurrency(estimate.yearly.changed),
      }),
    },
    {
      label: labels.oneOff,
      value: defaultCurrency(estimate.one_off),
      footer: translate('Charged once, on ordering or switching.'),
    },
    estimate.infosystem_current_monthly !== null && {
      label: translate('Infosystem now'),
      value: defaultCurrency(estimate.infosystem_current_monthly),
      footer: translate(
        'Monthly cost of the resources bound to this infosystem.',
      ),
    },
  ].filter(Boolean);
  const partial = !estimate.monthly || !estimate.yearly;

  return (
    <>
      <StatCardGrid stats={totals} />
      {hasUnknown && (
        <p className="text-sm text-warning mb-1">
          {translate(
            'Usage-based components are not included: their cost is unknown until they are used.',
          )}
        </p>
      )}
      <p className="text-sm text-tertiary mb-4">
        {partial
          ? translate(
              'Priced for {month}/{year}. Totals cover only the resources in your projects.',
              { month: estimate.month, year: estimate.year },
            )
          : translate(
              'Priced for {month}/{year}. Totals cover the whole organization, since volume discounts are shared across it.',
              { month: estimate.month, year: estimate.year },
            )}
      </p>
      <Card className="mb-4">
        <CardHeader>
          <CardTitle as="div" className="mb-0">
            {translate('Lines that change')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <SimpleTable<EstimateLine>
            columns={lineColumns}
            rows={changedLines}
          />
        </CardContent>
      </Card>
      {estimate.one_off_lines.length > 0 && (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle as="div" className="mb-0">
              {translate('One-off charges')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleTable<EstimateOneOffLine>
              columns={oneOffColumns}
              rows={estimate.one_off_lines}
            />
          </CardContent>
        </Card>
      )}
      {notEstimated}
    </>
  );
};

const CostsRefused: FC<{ reason: string }> = ({ reason }) => (
  <AlertItem variant="info" type="floating" title={reason} />
);

const Scenario: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const nextKey = useRef(1);
  const [rows, setRows] = useState<ChangeRow[]>([]);
  const { resources } = useBoundResources(infosystem.uuid);
  const { data: plannedComponents = [] } = usePlannedComponents(
    infosystem.uuid,
  );

  const mutation = useMutation({
    mutationFn: (changes: ChangeRow[]) =>
      infosystemsEstimate({
        path: { uuid: infosystem.uuid },
        body: { changes: changes.map(toEstimateChange) },
      }).then((response) => response.data),
  });
  const { reset } = mutation;

  const addRow = useCallback(() => {
    const key = String(nextKey.current++);
    setRows((current) => [
      ...current,
      {
        key,
        action: resources.length ? 'resize' : 'add',
        addFrom: 'plan',
        limits: {},
      },
    ]);
  }, [resources.length]);

  const updateRow = useCallback(
    (row: ChangeRow) => {
      setRows((current) =>
        current.map((item) => (item.key === row.key ? row : item)),
      );
      reset();
    },
    [reset],
  );

  const removeRow = useCallback(
    (key: string) => {
      setRows((current) => current.filter((item) => item.key !== key));
      reset();
    },
    [reset],
  );

  const incomplete = rows.some((row) => getChangeRowProblem(row));
  const refusal = getEstimateRefusal(mutation.error);
  const errors =
    mutation.isError && !refusal
      ? getEstimateErrorMessages(getErrorBody(mutation.error))
      : [];

  return (
    <>
      <Card className="mb-4">
        <CardHeader>
          <CardTitle as="div" className="mb-0">
            {translate('Scenario')}
          </CardTitle>
          <CardToolbar>
            <BaseButton
              label={translate('Add change')}
              iconNode={<PlusCircleIcon weight="bold" />}
              variant="tertiary"
              onClick={addRow}
            />
          </CardToolbar>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-tertiary mb-0">
            {translate(
              'Describe changes to this infosystem and price them. Nothing is ordered or saved. With no changes, the estimate shows what the infosystem costs now.',
            )}
          </p>
          {rows.map((row, index) => (
            <ChangeRowEditor
              key={row.key}
              row={row}
              index={index}
              infosystem={infosystem}
              boundResources={resources}
              plannedComponents={plannedComponents}
              onChange={updateRow}
              onRemove={() => removeRow(row.key)}
            />
          ))}
          {refusal && <CostsRefused reason={refusal} />}
          {mutation.isError && !refusal && (
            <AlertItem
              variant="error"
              title={translate('Unable to estimate the scenario.')}
              body={errors.length ? errors.join(' ') : undefined}
            />
          )}
          <div>
            <BaseButton
              label={translate('Estimate')}
              iconNode={<CalculatorIcon weight="bold" />}
              variant="primary"
              onClick={() => mutation.mutate(rows)}
              disabled={incomplete || mutation.isPending}
              disabledReason={
                incomplete
                  ? translate('Complete every change first.')
                  : mutation.isPending
                    ? translate('Estimating...')
                    : undefined
              }
            />
          </div>
        </CardContent>
      </Card>
      {mutation.data && <EstimateResult estimate={mutation.data} />}
    </>
  );
};

/** A what-if: changes to the bound resources, priced and never saved. */
export const EstimateTab: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  // Whether the user is shown costs at all: the current cost answers it.
  const current = useCurrentCost(infosystem.uuid);
  if (current.isLoading) return <LoadingSpinner />;
  if (current.refusal) return <CostsRefused reason={current.refusal} />;
  if (current.isError) return <LoadingErred loadData={current.refetch} />;
  return <Scenario infosystem={infosystem} />;
};
