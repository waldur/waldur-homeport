import { DateTime } from 'luxon';
import { useMemo } from 'react';
import {
  BasePublicPlan,
  LimitPeriodEnum,
  PublicOfferingDetails,
  ProviderPlanDetails as Plan,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { formatCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import {
  getPrepaidDurationMonths,
  showsPrepaidLimitsAsTotal,
} from '@/marketplace/common/prepaidTotalDisplay';
import { getFormLimitParser } from '@/marketplace/common/registry';
import {
  getBillingPeriods,
  getLimitPeriodMultiplier,
} from '@/marketplace/common/utils';
import { useOrderFormData } from '@/marketplace/deploy/selectors';
import { Limits } from '@/marketplace/details/types';
import { parseOfferingLimits } from '@/marketplace/offerings/store/limits';
import {
  evaluateTiers,
  parseFormulaToTiers,
} from '@/marketplace/offerings/update/plans/discountFormula';

import { getEffectiveComponents } from './effectiveComponents';
import { Component, PlanPeriod, PricesData } from './types';

export const combinePrices = (
  plan: BasePublicPlan,
  limits: Limits,
  usages: Limits,
  offering: Pick<PublicOfferingDetails, 'type' | 'components'> &
    Partial<Pick<PublicOfferingDetails, 'plugin_options'>>,
  end_date?: string,
  start_date?: string,
): PricesData => {
  if (plan && offering) {
    const prepaidAsTotal = showsPrepaidLimitsAsTotal(offering.plugin_options);
    const { periods, multipliers, periodKeys } = getBillingPeriods(plan.unit);
    const offeringLimits = parseOfferingLimits(offering);
    // Billing fields come from the plan: a usage plan turns the builtin limit
    // components of an OpenStack offering into usage rows, for example.
    const offeringComponents = getEffectiveComponents(offering, plan);

    // A prepaid amount is multiplied by the months of the period, counted the
    // way the backend bills them and the agent budgets them: a partial month
    // rounds up.
    const effectiveStartDate = start_date || DateTime.now().toISODate();
    const durationInMonths = getPrepaidDurationMonths(
      effectiveStartDate,
      end_date,
    );

    const components: Component[] = offeringComponents.map((component) => {
      let amount = 0;
      let displayAmount: number | undefined;
      if (
        component.billing_type === 'limit' &&
        limits &&
        limits[component.type]
      ) {
        amount = limits[component.type];
      } else if (
        component.billing_type === 'usage' &&
        usages &&
        usages[component.type]
      ) {
        amount = usages[component.type] || 0;
      } else if (
        component.billing_type === 'fixed' &&
        plan.quotas &&
        plan.quotas[component.type]
      ) {
        amount = plan.quotas[component.type] || 0;
      } else if (
        component.billing_type === 'one' ||
        component.billing_type === 'few'
      ) {
        // If the one-time component is prepaid, take its value from limits.
        // Billing multiplies only a one-time component by the months; a `few`
        // one is charged its plan amount even when an older offering marks it
        // prepaid and stored limits carry its type.
        if (
          component.billing_type === 'one' &&
          component.is_prepaid &&
          limits &&
          limits[component.type]
        ) {
          amount = limits[component.type];
          displayAmount = amount;
          if (durationInMonths) {
            amount *= durationInMonths;
          }
        } else {
          // For non-prepaid one-time components, use plan quotas if available.
          // Use != null to properly handle quota value of 0
          amount =
            plan.quotas && plan.quotas[component.type] != null
              ? plan.quotas[component.type]
              : 1;
        }
      }
      // A limit component carries no plan-side quantity: the customer picks it
      // when ordering. Without any limits behind the plan (public offering
      // pricing) `amount` falls back to 0, which is not an included quantity.
      // A limits object that merely omits this component is a placed order that
      // requested none of it, so only a wholly absent one counts as unknown.
      const quantityUnknown = component.billing_type === 'limit' && !limits;

      const price = Number(plan.prices[component.type]) || 0;
      // The price from the plan component is always per billing unit
      // (per the plan's unit field: hour, day, month, etc.).
      // The limit_period only defines how limits are evaluated/reset,
      // not how prices are denominated.
      const rawSubTotal = price * amount;

      // Volume discounts are configured per plan component. A discount can be
      // previewed live only when its scope is per-resource (otherwise it
      // depends on the customer's other resources) and its billed quantity is
      // known at order time (every billing type except usage-based, which is
      // metered later) and its formula is tier-shaped (client-evaluable).
      // Every other case is applied at invoice finalization.
      const planComponent = plan.components?.find(
        (pc) => pc.type === component.type,
      );
      const discountFormula = (planComponent?.discount_formula || '').trim();

      let discountApplied = false;
      let discountAmount = 0;
      let discountPercent = 0;
      let discountDeferred = false;

      if (discountFormula) {
        const tiers = parseFormulaToTiers(discountFormula);
        const previewable =
          planComponent?.discount_aggregation === 'resource' &&
          component.billing_type !== 'usage' &&
          tiers !== null &&
          tiers.length > 0;
        if (previewable) {
          // The tier threshold is expressed in component units (e.g. TB), so
          // evaluate it on the raw entered volume — for prepaid components
          // `amount` is already duration-multiplied and would cross the tier
          // regardless of the actual volume. The resulting percentage still
          // applies to the whole (duration-multiplied) charge.
          const percent = evaluateTiers(tiers, displayAmount ?? amount);
          if (percent > 0) {
            discountApplied = true;
            discountPercent = percent;
            discountAmount = (rawSubTotal * percent) / 100;
          }
        } else {
          discountDeferred = true;
        }
      }

      const subTotal = rawSubTotal - discountAmount;
      const prices = multipliers.map((mult) => mult * subTotal);
      const limitPeriodPrice = periodKeys.includes('monthly')
        ? subTotal *
          getLimitPeriodMultiplier(
            component.limit_period,
            periodKeys,
            multipliers,
          )
        : subTotal;

      return {
        ...component,
        amount,
        quantityUnknown,
        displayAmount,
        durationInMonths: displayAmount != null ? durationInMonths : undefined,
        // `amount` is then the total for the period, which the offering asks
        // to state ahead of the monthly figure. Only a one-time component: the
        // backend neither totals nor bills a prepaid `few` one per month.
        showTotalAmount:
          prepaidAsTotal &&
          component.billing_type === 'one' &&
          displayAmount != null &&
          durationInMonths != null,
        prices,
        subTotal,
        limitPeriodPrice,
        price,
        min_value: offeringLimits[component.type].min,
        max_value: offeringLimits[component.type].max,
        discountApplied,
        discountAmount,
        discountPercent,
        discountDeferred,
      };
    });
    const fixedComponents = components.filter(
      (component) => component.billing_type === 'fixed',
    );
    const fixedSubTotal = fixedComponents.reduce(
      (result, item) => result + item.subTotal,
      0,
    );

    const limitComponents = components.filter(
      (component) => component.billing_type === 'limit',
    );
    const limitSubTotal = limitComponents.reduce(
      (result, item) => result + item.subTotal,
      0,
    );

    const prepaidComponents = components.filter(
      (component) =>
        component.billing_type === 'one' && component.is_prepaid === true,
    );
    const prepaidSubTotal = prepaidComponents.reduce(
      (result, item) => result + item.subTotal,
      0,
    );

    const subscriptionSubTotal =
      fixedSubTotal + limitSubTotal + prepaidSubTotal;
    const totalPeriods = multipliers.map(
      (mult) => mult * subscriptionSubTotal || 0,
    );

    const total = subscriptionSubTotal;

    return {
      components,
      periods,
      total,
      totalPeriods,
      periodKeys,
      multipliers,
      unit: plan.unit,
    };
  } else {
    return {
      components: [],
      periods: [],
      total: 0,
      totalPeriods: [],
      periodKeys: [],
      multipliers: [],
      unit: '',
    };
  }
};

const sumSubTotals = (components: Component[]) =>
  components.reduce((total, component) => total + component.subTotal, 0);

const calculateTotalPeriods = (components: Component[]) => {
  return components.reduce((totalPeriods, component) => {
    component.prices.forEach((price, i) => {
      if (!totalPeriods[i]) totalPeriods[i] = 0;
      totalPeriods[i] += price;
    });
    return totalPeriods;
  }, []);
};

export const LIMIT_PERIODS: LimitPeriodEnum[] = [
  'month',
  'quarterly',
  'annual',
];

export const useComponentsDetailPrices = (prices: PricesData) => {
  const fixedRows = prices.components.filter(
    (component) => component.billing_type === 'fixed',
  );
  const initialRows = prices.components.filter(
    (component) =>
      component.billing_type === 'one' && component.is_prepaid == false,
  );
  const prepaidRows = prices.components.filter(
    (component) =>
      component.billing_type === 'one' && component.is_prepaid == true,
  );

  // Identify usage components that serve as overage for prepaid components
  const overageTypes = new Set(
    prepaidRows.map((c) => c.overage_component).filter(Boolean),
  );
  const overageRows = prices.components.filter(
    (component) =>
      component.billing_type === 'usage' && overageTypes.has(component.type),
  );
  const usageRows = prices.components.filter(
    (component) =>
      component.billing_type === 'usage' && !overageTypes.has(component.type),
  );
  const switchRows = prices.components.filter(
    (component) => component.billing_type === 'few',
  );
  const limitedRows = prices.components.filter(
    (component) => component.billing_type === 'limit',
  );
  const totalLimitedRows = limitedRows.filter(
    (component) =>
      !component.limit_period || component.limit_period === 'total',
  );
  const periodicLimitedRows = limitedRows.filter(
    (component) => component.limit_period && component.limit_period !== 'total',
  );

  const periodicLimitedRowsByPeriod = useMemo<
    Record<
      LimitPeriodEnum,
      { rows: Component[]; totalPeriods: number[]; total: number }
    >
  >(
    () =>
      LIMIT_PERIODS.reduce(
        (acc, per) => {
          const rows = periodicLimitedRows.filter(
            (component) => component.limit_period === per,
          );
          acc[per] = {
            rows: rows,
            totalPeriods: calculateTotalPeriods(rows),
            total: Number(sumSubTotals(rows).toFixed(2)),
          };
          return acc;
        },
        {} as Record<
          LimitPeriodEnum,
          { rows: Component[]; totalPeriods: number[]; total: number }
        >,
      ),
    [periodicLimitedRows],
  );

  const fixedTotalPeriods = useMemo(
    () => calculateTotalPeriods(fixedRows),
    [fixedRows],
  );
  const periodicLimitedTotalPeriods = useMemo(
    () => calculateTotalPeriods(periodicLimitedRows),
    [periodicLimitedRows],
  );
  const initialTotalPeriods = useMemo(
    () => calculateTotalPeriods(initialRows),
    [initialRows],
  );
  const prepaidTotalPeriods = useMemo(
    () => calculateTotalPeriods(prepaidRows),
    [prepaidRows],
  );

  const switchTotalPeriods = useMemo(
    () => calculateTotalPeriods(switchRows),
    [switchRows],
  );
  const totalLimitTotalPeriods = useMemo(
    () => calculateTotalPeriods(totalLimitedRows),
    [totalLimitedRows],
  );

  const periodicTotalPeriods: number[] = useMemo(
    () =>
      prices.periods.map(
        (_, i) =>
          (fixedTotalPeriods[i] || 0) + (periodicLimitedTotalPeriods[i] || 0),
      ),
    [fixedTotalPeriods, periodicLimitedTotalPeriods],
  );

  const periodicTotal: number = useMemo(
    () =>
      Number(
        sumSubTotals(
          (fixedRows || []).concat(periodicLimitedRows || []),
        ).toFixed(2),
      ),
    [fixedRows, periodicLimitedRows],
  );

  const oneTimeTotal: number = useMemo(
    () =>
      (initialTotalPeriods[0] || 0) +
      (prepaidTotalPeriods[0] || 0) +
      (switchTotalPeriods[0] || 0) +
      (totalLimitTotalPeriods[0] || 0),
    [initialTotalPeriods, switchTotalPeriods, totalLimitTotalPeriods],
  );

  const hasPeriodicCost =
    fixedRows.length > 0 ||
    usageRows.length > 0 ||
    periodicLimitedRows.length > 0;
  const hasOneTimeCost =
    initialRows.length > 0 ||
    switchRows.length > 0 ||
    totalLimitedRows.length > 0 ||
    prepaidRows.length > 0;

  return {
    periodic: {
      hasPeriodicCost,
      fixedRows,
      fixedTotalPeriods,
      usageRows,
      limitedRows: periodicLimitedRows,
      limitedRowsByPeriod: periodicLimitedRowsByPeriod,
      limitedTotalPeriods: periodicLimitedTotalPeriods,
      totalPeriods: periodicTotalPeriods,
      total: periodicTotal,
      /** Consider the fixed and usage based components on a monthly basis for now. */
      hasMonthlyCost:
        periodicLimitedRowsByPeriod['month'].rows.length > 0 ||
        fixedRows.length > 0 ||
        usageRows.length > 0,
    },
    oneTime: {
      hasOneTimeCost,
      initialRows,
      prepaidRows,
      overageRows,
      switchRows,
      totalLimitedRows,
      initialTotalPeriods,
      prepaidTotalPeriods,
      switchTotalPeriods,
      totalLimitTotalPeriods,
      oneTimeTotal,
    },
  };
};

/** " /mo", " /quarter" or " /year" after an amount stated for `period`. */
export const getPlanPeriodSuffix = (period?: PlanPeriod) =>
  !period
    ? ''
    : period === 'annual'
      ? translate(' /year')
      : period === 'quarterly'
        ? translate(' /quarter')
        : translate(' /mo');

/**
 * The period the plan's recurring prices are stated in: a month, or a quarter
 * on a plan priced per quarter. A plan priced per quantity has none.
 */
export const getBasePlanPeriod = (
  periodKeys: string[],
  unit?: string,
): PlanPeriod | undefined =>
  periodKeys.includes('monthly')
    ? 'monthly'
    : unit === 'quarter'
      ? 'quarterly'
      : undefined;

/** Where the monthly figure sits in `periodKeys`, or the plan unit's own. */
export const getMonthlyPriceIndex = (periodKeys: string[]) =>
  Math.max(periodKeys.indexOf('monthly'), 0);

const sumDiscounts = (components: Component[]) =>
  components.reduce(
    (total, component) => total + (component.discountAmount || 0),
    0,
  );

/**
 * The order's total as it is shown to the customer: the recurring costs for one
 * month plus the one-time costs.
 *
 * A component's `subTotal` (and so `periodic.total`) is per plan unit, so it
 * must not be summed as is: on a plan priced per day it is a day's cost. The
 * recurring part is scaled to a month here, and the volume discount with it,
 * so the deploy page and the summary dialog state the same figures.
 */
export const getOrderTotals = (
  prices: PricesData,
  { periodic, oneTime }: ReturnType<typeof useComponentsDetailPrices>,
) => {
  const monthlyPriceIndex = getMonthlyPriceIndex(prices.periodKeys);
  const monthlyMultiplier = prices.multipliers[monthlyPriceIndex] ?? 1;
  const monthlyRecurring = periodic.totalPeriods[monthlyPriceIndex] || 0;
  const discount =
    sumDiscounts([...periodic.fixedRows, ...periodic.limitedRows]) *
      monthlyMultiplier +
    sumDiscounts([
      ...oneTime.initialRows,
      ...oneTime.prepaidRows,
      ...oneTime.switchRows,
      ...oneTime.totalLimitedRows,
    ]);
  return {
    monthlyRecurring,
    total: monthlyRecurring + oneTime.oneTimeTotal,
    discount,
  };
};

interface OrderPricesProps {
  offering: Pick<PublicOfferingDetails, 'type' | 'components' | 'plans'>;
  plan?: any;
  limits?: any;
  order?: any;
  viewMode?: boolean;
  type?: string;
  /**
   * Length of a prepaid subscription named in months rather than by an end
   * date, for the surfaces that have no start date to hang one on (see
   * PrepaidMonthsMode).
   */
  prepaidDurationMonths?: number;
}

// Prices track the form values (plan/limits/dates). Requires a surrounding
// <Form> — useOrderFormData reads it via useFormState. In read-only viewMode
// the caller supplies an inert Form (see TabbedPlanComponents), so formData is
// empty and prices fall back to the passed plan/limits.
export const useOrderPrices = (props: OrderPricesProps): PricesData =>
  usePricesFromFormData(props, useOrderFormData());

const usePricesFromFormData = (
  props: OrderPricesProps,
  formData: any,
): PricesData => {
  const plan: Plan = useMemo(() => {
    if (props.viewMode && props.order) {
      if (props.order.plan_uuid) {
        if (props.type && props.type === 'old') {
          return props.offering.plans?.find(
            (plan) => plan.uuid === props.order.old_plan_uuid,
          );
        }
        return props.offering.plans?.find(
          (plan) => plan.uuid === props.order.plan_uuid,
        );
      } else {
        return props.offering.plans?.[0];
      }
    }
    return formData?.plan || props.plan;
  }, [props, formData]);

  const limits: Limits = useMemo(() => {
    const limitParser = getFormLimitParser(props.offering.type);
    if (props.viewMode && props.order) {
      // An order always answers the question, even when it requested no limits
      // at all — normalise so its plan never reads as "chosen at order time".
      return limitParser(props.order.limits) || {};
    }
    return formData?.limits || props.limits;
  }, [props, formData]);

  const startDate = formData?.start_date;
  // combinePrices takes dates; the month it lands in is irrelevant.
  const endDate = props.prepaidDurationMonths
    ? DateTime.fromISO(startDate || DateTime.now().toISODate())
        .plus({ months: props.prepaidDurationMonths })
        .toISODate()
    : formData?.attributes?.end_date;

  return useMemo(
    () => combinePrices(plan, limits, {}, props.offering, endDate, startDate),
    [plan, limits, props.offering, endDate, startDate],
  );
};

interface CostParts {
  total: string;
  details: string;
}

/**
 * Generates an object with total cost and calculation details for a prepaid component.
 * @param component The offering component, whose `amount` is the total for the period.
 * @param endDate The subscription end date, used to calculate duration.
 * @returns An object with `total` and `details` strings.
 */
export const getPrepaidCostParts = (
  component: Component,
  endDate: string,
  startDate?: string,
): CostParts => {
  const currency = ENV.plugins.WALDUR_CORE.CURRENCY_NAME;
  const formattedTotal = formatCurrency(component.subTotal, currency, 4);

  // Don't show details if the price or amount is zero
  if (component.price === 0 || component.amount === 0) {
    return {
      total: formattedTotal,
      details: '', // Return empty details string
    };
  }

  const effectiveStartDate = startDate || DateTime.now().toISODate();
  // The component carries the duration it was priced with — the only figure
  // available where the period is a length (see PrepaidMonthsMode).
  const durationInMonths =
    component.durationInMonths ??
    getPrepaidDurationMonths(effectiveStartDate, endDate);

  // The component.amount is the total for the whole period.
  // We need the base amount per month for the details string.
  const baseAmount =
    durationInMonths > 0
      ? component.amount / durationInMonths
      : component.amount;

  const formattedPrice = formatCurrency(component.price, currency, 4);
  const calculationBase = `(${baseAmount} ${component.measured_unit} × ${formattedPrice})`;

  // Only add the duration part if it's more than one month
  const durationDetails =
    durationInMonths > 1 ? ` x ${durationInMonths} ${translate('mo')}` : '';

  return {
    total: formattedTotal,
    details: `${calculationBase}${durationDetails}`,
  };
};
