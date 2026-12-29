import React, { useMemo } from 'react';
import { Field } from 'react-final-form';
import { composeValidators } from 'waldur-form';
import { PublicOfferingDetails, Offering } from 'waldur-js-client';
import { Switch } from 'waldur-ui';

import { formatIntField, getLimitParser } from '../amounts';
import { getOfferingComponentValidator } from '../offeringLimits';
import { Component, PlanPeriod } from '../types';

import { ComponentRow2 } from './ComponentRow';
import { MeasuredUnitInput } from './MeasuredUnitInput';

interface ComponentEditRowProps {
  component: Component;
  hidePrices?: boolean;
  period?: PlanPeriod;
  activePriceIndex?: number;
  offering?: PublicOfferingDetails | Offering;
}

const RowWrapper2 = (
  props: any & {
    offeringComponent: Component;
    hidePrices?: boolean;
    period?: PlanPeriod;
    activePriceIndex?: number;
    offering: PublicOfferingDetails | Offering;
  },
) => (
  <ComponentRow2
    offeringComponent={props.offeringComponent}
    hidePrices={props.hidePrices}
    period={props.period}
    activePriceIndex={props.activePriceIndex}
  >
    {props.offeringComponent.is_boolean ? (
      <Switch
        label=""
        checked={parseInt(props.input.value) === 1}
        onCheckedChange={(value) => props.input.onChange(value ? 1 : 0)}
      />
    ) : (
      <MeasuredUnitInput
        id={`limit-${props.offeringComponent.type}`}
        input={props.input}
        meta={props.meta}
        component={props.offeringComponent}
      />
    )}
  </ComponentRow2>
);

export const ComponentEditRow2: React.FC<ComponentEditRowProps> = (props) => {
  const validate = useMemo(
    () => getOfferingComponentValidator(props.component),
    [props.component.min_value, props.component.max_value],
  );
  const validateValue = composeValidators(...validate);

  return (
    <Field
      name={`limits.${props.component.type}`}
      parse={getLimitParser(props.component)}
      format={formatIntField}
      validate={validateValue}
      component={RowWrapper2}
      offeringComponent={props.component}
      hidePrices={props.hidePrices}
      period={props.period}
      activePriceIndex={props.activePriceIndex}
      offering={props.offering}
    />
  );
};
