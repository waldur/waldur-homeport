import { useMemo, useState } from 'react';
import { LimitPeriodEnum } from 'waldur-js-client';

import { PropertyList } from 'waldur-ui';

import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { getActiveFixedPricePaymentProfile } from '@/invoices/details/utils';

import { ComponentRowTotal } from './ComponentRowTotal';
import { ControlRows } from './ControlRows';
import { FixedRows } from './FixedRows';
import { PlanDetailsTableProps, PlanPeriod } from './types';
import { UsageRows } from './UsageRows';
import { getBasePlanPeriod, useComponentsDetailPrices } from './utils';

export const PeriodicTab = ({
  periodic,
  limitPeriod,
  customer,
  periodKeys,
  periods,
  unit,
  viewMode,
  readOnlyLimits,
  concealBillingInfo = false,
  offering,
}: {
  periodic: ReturnType<typeof useComponentsDetailPrices>['periodic'];
  customer;
  /** If set, only render components of this period (fixed & usage components are also rendered for monthly period) */
  limitPeriod?: LimitPeriodEnum;
  concealBillingInfo?: boolean;
  readOnlyLimits?: boolean;
} & Pick<
  PlanDetailsTableProps,
  'periodKeys' | 'periods' | 'viewMode' | 'offering'
> &
  Partial<Pick<PlanDetailsTableProps, 'unit'>>) => {
  const [selectedPeriod, setSelectedPeriod] = useState<PlanPeriod>('monthly');

  // A quarterly or annual limit is billed once per its period, so its tab
  // states that period's cost; the other tabs state the plan's own period
  // (a month, or a quarter on a plan priced per quarter), which the yearly
  // estimate can switch to a year.
  const ownLimitPeriod =
    periodKeys.includes('monthly') &&
    (limitPeriod === 'quarterly' || limitPeriod === 'annual');
  const basePeriod = getBasePlanPeriod(periodKeys, unit);
  // The rows' prices: the plan's own period, or a year for the estimate.
  const period: PlanPeriod | undefined =
    selectedPeriod === 'annual' && periodKeys.includes('annual')
      ? 'annual'
      : basePeriod;
  const totalPeriod: PlanPeriod | undefined = ownLimitPeriod
    ? limitPeriod === 'annual'
      ? 'annual'
      : 'quarterly'
    : period;
  const canSwitchPeriod =
    !ownLimitPeriod && Boolean(basePeriod) && periods.length > 1;

  const activeFixedPriceProfile =
    customer && getActiveFixedPricePaymentProfile(customer.payment_profiles);

  const shouldConcealPrices =
    isFeatureVisible(MarketplaceFeatures.conceal_prices) ||
    concealBillingInfo ||
    customer?.display_billing_info_in_projects === false;

  const activePriceIndex = useMemo(() => {
    const index = periodKeys.indexOf(period);
    return index > -1 ? index : 0;
  }, [periodKeys, period]);

  /**
   * Total amount for the selected limitPeriod.
   * If limitPeriod is set, uses limitedRowsByPeriod; otherwise uses periodic.total.
   * For now, fixed-price totals are always shown for the monthly period (or if period is not set).
   */
  const totalPeriods = useMemo(() => {
    if (!limitPeriod) {
      return periodic.totalPeriods;
    }
    if (limitPeriod === 'month') {
      return periodic.totalPeriods.map(
        (_, i) =>
          (periodic.limitedRowsByPeriod[limitPeriod].totalPeriods[i] ?? 0) +
          (periodic.fixedTotalPeriods[i] ?? 0),
      );
    }
    return periodic.limitedRowsByPeriod[limitPeriod].totalPeriods;
  }, [limitPeriod, periodic]);

  const limitedRows = !limitPeriod
    ? periodic.limitedRows
    : periodic.limitedRowsByPeriod[limitPeriod].rows;

  const totalAmount = ownLimitPeriod
    ? limitedRows.reduce(
        (sum, row) => sum + (row.limitPeriodPrice ?? row.subTotal),
        0,
      )
    : totalPeriods[activePriceIndex];

  // Configurable components contribute nothing until a quantity is chosen, so
  // the sum below is the cheapest the plan can be rather than its price. On the
  // order form the customer supplies the quantities, so the sum is exact.
  const isFloor =
    viewMode && limitedRows.some((component) => component.quantityUnknown);

  return (
    <section>
      <PropertyList>
        {!limitPeriod ||
          (limitPeriod === 'month' && (
            <>
              {/* Fixed */}
              {periodic.fixedRows.length > 0 && (
                <FixedRows
                  components={periodic.fixedRows}
                  hidePrices={Boolean(
                    activeFixedPriceProfile || shouldConcealPrices,
                  )}
                  period={period}
                  activePriceIndex={activePriceIndex}
                />
              )}

              {/* Usage */}
              {periodic.usageRows.length > 0 && (
                <UsageRows
                  components={periodic.usageRows}
                  hidePrices={shouldConcealPrices}
                  period={period}
                />
              )}
            </>
          ))}

        {/* Limit */}
        {periodic.limitedRows.length > 0 && (
          <ControlRows
            components={limitedRows}
            hidePrices={Boolean(shouldConcealPrices)}
            viewMode={viewMode}
            readOnlyLimits={readOnlyLimits}
            period={period}
            activePriceIndex={activePriceIndex}
            offering={offering}
          />
        )}

        {!activeFixedPriceProfile && !shouldConcealPrices ? (
          <ComponentRowTotal
            amount={totalAmount}
            period={totalPeriod}
            setPeriod={canSwitchPeriod ? setSelectedPeriod : null}
            isFloor={isFloor}
            hasUsage={
              (!limitPeriod || limitPeriod === 'month') &&
              periodic.usageRows.length > 0
            }
          />
        ) : null}
      </PropertyList>
    </section>
  );
};
