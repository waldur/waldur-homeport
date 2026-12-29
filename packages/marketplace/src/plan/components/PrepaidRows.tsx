import { useMemo } from 'react';
import { Field } from 'react-final-form';
import { composeValidators } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { PropertyItem } from 'waldur-ui';

import { formatIntField, getLimitParser } from '../amounts';
import {
  formatComponentQuantity,
  formatQuantityLabel,
} from '../componentQuantity';
import { getOfferingComponentValidator } from '../offeringLimits';
import { useOrderFormValues } from '../orderPrices';
import { useFormatPlanPrice, usePlanCurrency } from '../planCurrency';
import { getPrepaidCostParts } from '../prepaidCost';
import { formatMonthCount } from '../prepaidTotalDisplay';
import { Component } from '../types';

import { ComponentCost } from './ComponentCost';
import { MeasuredUnitInput } from './MeasuredUnitInput';

const PrepaidRow = ({
  component,
  overageComponent,
  hidePrices,
  viewMode,
}: {
  component: Component;
  overageComponent?: Component;
  hidePrices?: boolean;
  /** Read-only surfaces (proposal resource requests, public plan details). */
  viewMode?: boolean;
}) => {
  const formData = useOrderFormValues();
  const currency = usePlanCurrency();
  const formatPrice = useFormatPlanPrice();
  const endDate = formData?.attributes?.end_date;
  const startDate = formData?.start_date;
  const cost = getPrepaidCostParts(component, currency, endDate, startDate);
  const validate = useMemo(
    () => getOfferingComponentValidator(component),
    [component.min_value, component.max_value],
  );
  const validateValue = composeValidators(...validate);
  // The figure entered is per month; an offering that shows prepaid limits as
  // one total says beside it what the subscription adds up to.
  const totalHint = component.showTotalAmount ? (
    <span className="block font-normal text-quaternary">
      {translate('Total for {months}: {total}', {
        months: formatMonthCount(component.durationInMonths),
        total: formatComponentQuantity(component.amount, component),
      })}
    </span>
  ) : null;

  return (
    <>
      <PropertyItem
        key={component.type}
        label={component.name}
        description={
          hidePrices ? null : <ComponentCost component={component} />
        }
        value={
          // Every other row honours viewMode; this one did not, so a read-only
          // proposal showed an editable box bound to a form nothing submits —
          // and it read 0 regardless of the quantity actually requested.
          // displayAmount is the requested figure before the duration
          // multiplier, which is what the total beside it already accounts for.
          viewMode ? (
            <span>
              {formatQuantityLabel(
                component.displayAmount ?? component.amount,
                component,
              )}
              {totalHint}
            </span>
          ) : (
            <>
              <Field
                name={`limits.${component.type}`}
                parse={getLimitParser(component)}
                format={formatIntField}
                validate={validateValue}
                render={({ input, meta }) => (
                  <MeasuredUnitInput
                    input={input}
                    meta={meta}
                    component={component}
                  />
                )}
              />
              {totalHint}
            </>
          )
        }
        actions={
          hidePrices ? null : (
            <>
              <span className="block">
                {translate('Total')}: {cost.total}
              </span>
              {cost.details && (
                <span className="font-normal text-quaternary">
                  {cost.details}
                </span>
              )}
            </>
          )
        }
      />
      {overageComponent && (
        <PropertyItem
          label={overageComponent.name}
          description={
            hidePrices
              ? null
              : overageComponent.measured_unit
                ? translate('Cost: {price} per {unit}', {
                    price: formatPrice(overageComponent.price),
                    unit: overageComponent.measured_unit,
                  })
                : translate('Cost: {price}', {
                    price: formatPrice(overageComponent.price),
                  })
          }
          value={
            <span className="text-quaternary">
              {translate('Usage beyond prepaid amount')}
            </span>
          }
        />
      )}
    </>
  );
};

export const PrepaidRows = (props: {
  components: Component[];
  overageComponents?: Component[];
  hidePrices?: boolean;
  viewMode?: boolean;
}) => {
  return (
    <>
      {props.components.map((component) => (
        <PrepaidRow
          key={component.type}
          component={component}
          hidePrices={props.hidePrices}
          viewMode={props.viewMode}
          overageComponent={props.overageComponents?.find(
            (o) => o.type === component.overage_component,
          )}
        />
      ))}
    </>
  );
};
