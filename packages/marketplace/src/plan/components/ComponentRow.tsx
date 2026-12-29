import React, { PropsWithChildren } from 'react';
import { formatCurrency, translate } from 'waldur-i18n-runtime';
import { LimitPeriodEnum } from 'waldur-js-client';
import { PropertyItem } from 'waldur-ui';

import { usePlanCurrency } from '../planCurrency';
import { getPlanPeriodSuffix } from '../prices';
import { Component, PlanPeriod } from '../types';

import { ComponentCost } from './ComponentCost';

interface ComponentRowProps {
  offeringComponent: Component;
  period?: PlanPeriod;
  activePriceIndex?: number;
  hidePrices?: boolean;
  /** Set when the quantity is unknown, so no total can be stated yet. */
  hideTotal?: boolean;
}

export const ComponentRow2: React.FC<PropsWithChildren<ComponentRowProps>> = (
  props,
) => {
  const currency = usePlanCurrency();
  const componentTotalPrice =
    props.offeringComponent.prices[props.activePriceIndex];

  const perPeriod = getPlanPeriodSuffix(props.period);

  const limitPeriod = props.offeringComponent.limit_period as LimitPeriodEnum;
  const perLimitPeriod =
    limitPeriod === 'annual'
      ? translate(' /year')
      : limitPeriod === 'quarterly'
        ? translate(' /quarter')
        : '';

  return (
    <PropertyItem
      data-testid={`row-${props.offeringComponent.type}`}
      label={props.offeringComponent.name}
      description={
        props.hidePrices ? null : (
          <ComponentCost component={props.offeringComponent} />
        )
      }
      value={props.children}
      actions={
        !props.hidePrices &&
        (props.hideTotal ? (
          <span className="block">—</span>
        ) : (
          <>
            <span className="block">
              {translate('Total')}
              {': '}
              {formatCurrency(
                perLimitPeriod
                  ? (props.offeringComponent.limitPeriodPrice ??
                      props.offeringComponent.subTotal)
                  : componentTotalPrice,
                currency,
                4,
              )}
              {perLimitPeriod || perPeriod}
            </span>
            {perLimitPeriod ? (
              <span className="text-xs">
                {formatCurrency(componentTotalPrice, currency, 4)}
                {perPeriod}
              </span>
            ) : null}
          </>
        ))
      }
    />
  );
};
