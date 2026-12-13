import { LimitPeriodEnum } from 'waldur-js-client';

import { defaultCurrency } from '@/core/formatCurrency';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { getActiveFixedPricePaymentProfile } from '@/invoices/details/utils';
import { formatComponentQuantity } from '@/marketplace/common/componentQuantity';
import { formatMonthCount } from '@/marketplace/common/prepaidTotalDisplay';
import { CheckoutPricingRow } from '@/marketplace/deploy/CheckoutPricingRow';
import { Customer } from '@/workspace/types';

import { Component, PricesData } from './types';
import {
  getMonthlyPriceIndex,
  getOrderTotals,
  useComponentsDetailPrices,
} from './utils';

interface OrderSummaryPlanRowsProps {
  priceData: PricesData;
  customer: Pick<Customer, 'name' | 'uuid' | 'url' | 'payment_profiles'>;
  hasTotal?: boolean;
  concealPrices?: boolean;
}

/**
 * A row as "<name> <amount> <unit>", or just the name when there is no amount
 * to state — a component with no measured unit used to leave the name
 * trailing a space, and a boolean one printed a bare 1.
 *
 * Exported for its own tests: the component around it needs redux, a customer
 * and the feature flags, and none of that says anything about the label.
 */
export const getRowLabel = (component: Component) => {
  // The offering states prepaid limits as the total for the subscription: lead
  // with the amount the customer gets, and say how it was reached.
  if (component.showTotalAmount) {
    return translate('{name} {total} ({monthly} per month × {months})', {
      name: component.name,
      total: formatComponentQuantity(component.amount, component),
      monthly: formatComponentQuantity(component.displayAmount, component),
      months: formatMonthCount(component.durationInMonths),
    });
  }
  const qty = formatComponentQuantity(
    component.displayAmount ?? component.amount,
    component,
  );
  const base = qty ? `${component.name} ${qty}` : component.name;
  if (component.displayAmount != null && component.durationInMonths) {
    return `${base} × ${formatMonthCount(component.durationInMonths)}`;
  }
  return base;
};

const getPerLimitPeriod = (limitPeriod: LimitPeriodEnum) =>
  limitPeriod === 'annual'
    ? translate('/year')
    : limitPeriod === 'quarterly'
      ? translate('/quarter')
      : limitPeriod === 'month'
        ? translate('/mo')
        : '';

export const OrderSummaryPlanRows = (props: OrderSummaryPlanRowsProps) => {
  const activeFixedPriceProfile =
    props.customer &&
    getActiveFixedPricePaymentProfile(props.customer.payment_profiles);
  const shouldConcealPrices =
    isFeatureVisible(MarketplaceFeatures.conceal_prices) || props.concealPrices;

  const detailPrices = useComponentsDetailPrices(props.priceData);
  const { periodic, oneTime } = detailPrices;

  const monthlyPriceIndex = getMonthlyPriceIndex(props.priceData.periodKeys);
  // A plan priced per quarter has no monthly period, and its recurring costs
  // are stated per quarter, in its own unit, as the catalogue states them. A
  // plan priced per quantity has no period to state.
  const hasMonthlyPeriod = props.priceData.periodKeys.includes('monthly');
  const isQuarterPlan = !hasMonthlyPeriod && props.priceData.unit === 'quarter';
  const recurringSuffix = hasMonthlyPeriod
    ? getPerLimitPeriod('month')
    : isQuarterPlan
      ? getPerLimitPeriod('quarterly')
      : '';

  const oneTimeRows = [
    ...oneTime.initialRows,
    ...oneTime.prepaidRows,
    ...oneTime.switchRows,
    ...oneTime.totalLimitedRows,
  ];

  // The rows state recurring costs per month (per quarter on a quarter plan),
  // so the total and the discount do too.
  const {
    monthlyRecurring,
    total,
    discount: totalDiscount,
  } = getOrderTotals(props.priceData, detailPrices);
  const hasUsage = periodic.usageRows.length > 0;
  // "/mo" only when the whole total recurs: with a one-time charge in it, the
  // total is the first month's cost and the later months cost less.
  const amount =
    defaultCurrency(total || 0) +
    (monthlyRecurring && !oneTime.oneTimeTotal ? recurringSuffix : '');
  const totalLabel = hasUsage
    ? total
      ? translate('{amount} + usage', { amount })
      : translate('Billed by usage')
    : amount;

  return (
    <>
      {oneTime.hasOneTimeCost && (
        <div className="border-b border-b-secondary mb-4">
          {!shouldConcealPrices
            ? oneTimeRows.map((row, i) => (
                <CheckoutPricingRow
                  key={i}
                  label={getRowLabel(row)}
                  // Charged once, in the plan's own unit: never scaled to a
                  // month, which is how "One time cost" adds it up too.
                  value={defaultCurrency(row.prices[0])}
                />
              ))
            : oneTimeRows.map((row, i) => (
                <CheckoutPricingRow
                  key={i}
                  label={row.name}
                  value={formatComponentQuantity(
                    row.displayAmount ?? row.amount,
                    row,
                  )}
                />
              ))}
        </div>
      )}
      {periodic.hasPeriodicCost && (
        <div className="border-b border-b-secondary mb-4">
          {!shouldConcealPrices && activeFixedPriceProfile
            ? periodic.fixedRows.map((row, i) => (
                <CheckoutPricingRow
                  key={i}
                  label={getRowLabel(row)}
                  value={
                    defaultCurrency(row.prices[monthlyPriceIndex]) +
                    recurringSuffix
                  }
                />
              ))
            : periodic.fixedRows.map((row, i) => (
                <CheckoutPricingRow
                  key={i}
                  label={row.name}
                  value={formatComponentQuantity(row.amount, row)}
                />
              ))}
          {!shouldConcealPrices
            ? periodic.limitedRows.map((row, i) => (
                <CheckoutPricingRow
                  key={i}
                  label={getRowLabel(row)}
                  // What one billing of the limit costs: a quarterly limit
                  // is billed once a quarter, for the whole quarter.
                  // Without a monthly period, a row is per plan unit like the
                  // total it adds up to.
                  value={
                    defaultCurrency(row.limitPeriodPrice ?? row.subTotal) +
                    (hasMonthlyPeriod
                      ? getPerLimitPeriod(row.limit_period as LimitPeriodEnum)
                      : recurringSuffix)
                  }
                />
              ))
            : periodic.limitedRows.map((row, i) => (
                <CheckoutPricingRow
                  key={i}
                  label={row.name}
                  value={formatComponentQuantity(row.amount, row)}
                />
              ))}
        </div>
      )}
      {hasUsage && (
        <div className="border-b border-b-secondary mb-4">
          {periodic.usageRows.map((row, i) => (
            <CheckoutPricingRow
              key={i}
              label={row.name}
              value={
                shouldConcealPrices
                  ? translate('Usage based')
                  : translate('{price} per {unit}', {
                      price: defaultCurrency(row.price),
                      unit: row.measured_unit,
                    })
              }
            />
          ))}
        </div>
      )}
      {oneTime.hasOneTimeCost && !shouldConcealPrices && (
        <CheckoutPricingRow
          label={translate('One time cost')}
          value={defaultCurrency(oneTime.oneTimeTotal)}
        />
      )}
      {periodic.hasPeriodicCost &&
        !shouldConcealPrices &&
        activeFixedPriceProfile && (
          <CheckoutPricingRow
            label={
              isQuarterPlan
                ? translate('Quarterly cost')
                : translate('Monthly cost')
            }
            value={
              defaultCurrency(periodic.totalPeriods[monthlyPriceIndex]) +
              recurringSuffix
            }
          />
        )}
      {totalDiscount > 0 && !shouldConcealPrices && (
        <CheckoutPricingRow
          label={translate('Volume discount savings')}
          value={'-' + defaultCurrency(totalDiscount)}
          className="text-success"
        />
      )}
      {!shouldConcealPrices && props.hasTotal && (
        <CheckoutPricingRow
          label={translate('Total')}
          value={totalLabel}
          total
          className="text-lg"
        />
      )}
    </>
  );
};
