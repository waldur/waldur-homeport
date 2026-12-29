import { PlusMinusIcon } from '@phosphor-icons/react';
import { FC, useCallback } from 'react';
import { formatCurrency, translate } from 'waldur-i18n-runtime';
import { BaseButton, PropertyItem, useModal } from 'waldur-ui';

import { useFormatPlanPrice, usePlanCurrency } from '../planCurrency';
import { getPlanPeriodSuffix } from '../prices';
import { Component, PlanPeriod } from '../types';

import { EstimateUsageComponentDialog } from './EstimateUsageComponentDialog';

interface UsageComponentRowProps {
  offeringComponent: Component;
  period?: PlanPeriod;
  hidePrices?: boolean;
}

export const UsageComponentRow: FC<UsageComponentRowProps> = (props) => {
  const { openDialog } = useModal();
  const currency = usePlanCurrency();
  const formatPrice = useFormatPlanPrice();
  const onClick = useCallback(
    () =>
      openDialog(EstimateUsageComponentDialog, {
        size: 'lg',
        resolve: {
          component: props.offeringComponent,
          period: props.period,
          hidePrices: props.hidePrices,
          currency,
        },
      }),
    [props, currency],
  );

  const perPeriod = getPlanPeriodSuffix(props.period);

  const limitAmount = props.offeringComponent.limit_amount;
  const limitPeriod = props.offeringComponent.limit_period;
  const measuredUnit = props.offeringComponent.measured_unit;

  return (
    <PropertyItem
      label={props.offeringComponent.name}
      tooltip={
        limitAmount !== null && (
          // limit_period options: total, month, quarterly, annual
          <>
            {limitPeriod === 'total'
              ? translate('Limit: {limit} {unit} total', {
                  limit: limitAmount,
                  unit: measuredUnit,
                })
              : limitPeriod === 'quarterly'
                ? translate('Limit: {limit} {unit} per quarter', {
                    limit: limitAmount,
                    unit: measuredUnit,
                  })
                : limitPeriod === 'annual'
                  ? translate('Limit: {limit} {unit} per year', {
                      limit: limitAmount,
                      unit: measuredUnit,
                    })
                  : translate('Limit: {limit} {unit} per month', {
                      limit: limitAmount,
                      unit: measuredUnit,
                    })}
          </>
        )
      }
      description={
        !props.hidePrices
          ? measuredUnit
            ? translate('Cost: {price} per {unit}', {
                price: formatPrice(props.offeringComponent.price),
                unit: measuredUnit,
              })
            : translate('Cost: {price}', {
                price: formatPrice(props.offeringComponent.price),
              })
          : undefined
      }
      value={translate('Usage based')}
      actions={
        !props.hidePrices && (
          <>
            <div>
              {translate('Total: {currency} {period}', {
                currency: formatCurrency(0, currency, 4),
                period: perPeriod,
              })}
            </div>
            <div>
              <BaseButton
                variant="text-primary"
                onClick={onClick}
                className="p-0"
                iconNode={<PlusMinusIcon size={16} weight="bold" />}
                label={translate('Calculate price')}
                size="lg"
              />
            </div>
          </>
        )
      }
    />
  );
};
