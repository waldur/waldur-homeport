import { DateTime } from 'luxon';
import {
  BasePublicPlan,
  LimitChangeEstimateResponse,
  LimitChangeEstimateLine,
  LimitPeriodEnum,
  marketplacePublicOfferingsPlansRetrieve,
  marketplaceResourcesOfferingRetrieve,
  marketplaceResourcesRetrieve,
  Offering,
  OfferingComponent,
  projectsRetrieve,
  PublicOfferingDetails,
  Resource,
  User,
} from 'waldur-js-client';

import { formatDate, parseCalendarDate } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { formatUsageValue } from '@/core/formatNumber';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import {
  getFormLimitParser,
  getFormLimitSerializer,
} from '@/marketplace/common/registry';
import { LimitParser, Limits } from '@/marketplace/common/types';
import { getBillingPeriods } from '@/marketplace/common/utils';
import {
  getEffectiveComponents,
  resolvePlanComponents,
} from '@/marketplace/details/plan/effectiveComponents';
import { parseOfferingLimits } from '@/marketplace/offerings/store/limits';
import { OfferingLimits } from '@/marketplace/offerings/store/types';
import { TENANT_TYPE } from '@/openstack/constants';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';

type PlanWithComponents = Pick<BasePublicPlan, 'components'>;

/**
 * How a component's price is billed for the customer.
 * - `month` / `quarterly` / `annual`: recurring per period, charged at each period boundary.
 * - `total`: one-time charge for the whole resource lifetime; on limit changes only the delta is billed.
 * - `prepaid`: paid up-front for a duration; on limit changes the customer pays for the remaining months.
 */
type ChargeMode = 'month' | 'quarterly' | 'annual' | 'total' | 'prepaid';

export interface ComponentRowType {
  type: string;
  name: string;
  measured_unit: string;
  is_boolean: boolean;
  limit: number;
  usage: number;
  /** Decimal places the component accepts; 0 or absent means whole numbers. */
  limit_decimal_places?: number | null;
  /** Price for the relevant billing period at the new limit. */
  price: number;
  /** Difference vs. current limit, expressed in the same period. */
  changedPrice: number;
  subTotal: number;
  changedSubTotal: number;
  changedLimit: number;
  /** The new limit itself, for display without recomputing it. */
  newLimit: number;
  /** How the component is billed; drives the column suffix and the totals grouping. */
  chargeMode: ChargeMode;
  /** Localized suffix appended to the formatted price, e.g. "/mo", " /year", " one-time". */
  priceSuffix: string;
  /**
   * For a prepaid component: the backend's priced line for the change, once
   * quoted. `price` is then what is charged now (negative for a credit).
   */
  estimate?: LimitChangeEstimateLine;
  /**
   * For a lowered prepaid limit the offering carries over rather than
   * credits: the end date the paid-up value now lasts to.
   */
  movedEndDate?: string;
  /**
   * A changed prepaid limit the quote neither charges nor credits, and that
   * moves no end date: a decrease forfeited alongside a raise.
   */
  unpriced?: boolean;
}

export interface PeriodTotalRow {
  chargeMode: ChargeMode;
  label: string;
  total: number;
  changedTotal: number;
  priceSuffix: string;
}

export interface StateProps {
  components: ComponentRowType[];
  periodTotals: PeriodTotalRow[];
  orderCanBeApproved: boolean;
  shouldConcealPrices?: boolean;
  offering?: PublicOfferingDetails | Offering;
  newLimits?: Limits;
}

export interface FetchedData {
  resource: Resource;
  offering: PublicOfferingDetails;
  plan: BasePublicPlan;
  limitSerializer: LimitParser;
  usages: Limits;
  limits: Limits;
  initialValues: { limits: Limits; attachment?: File | null };
  offeringLimits: OfferingLimits;
  concealBillingInfo: boolean;
}

/**
 * Whether an offering exposes components whose limits a customer can change:
 * limit-based components or prepaid components.
 */
export const hasEditableLimitComponents = (
  offering?: {
    components?: ReadonlyArray<{
      type?: string;
      billing_type?: string;
      is_prepaid?: boolean;
    }>;
  },
  plan?: PlanWithComponents | null,
): boolean =>
  Boolean(
    resolvePlanComponents(
      (offering?.components ?? []) as OfferingComponent[],
      plan,
    ).some((c) => c.billing_type === 'limit' || c.is_prepaid),
  );

/**
 * May the user lower a limit its provider allows only to grow? The
 * restriction binds the consumer; staff and the offering's provider -- anyone
 * who could approve the update order on the provider side, through a role on
 * the offering, its organization or that organization's service provider --
 * may still lower it, as on the server.
 */
export const mayLowerIncreaseOnlyLimits = (
  user: Pick<User, 'is_staff' | 'permissions'> | undefined,
  resource: Partial<Pick<Resource, 'provider_uuid' | 'offering_uuid'>>,
): boolean =>
  Boolean(
    user &&
    hasPermission(user, {
      permission: PermissionEnum.APPROVE_ORDER,
      customerId: resource.provider_uuid,
      offeringId: resource.offering_uuid,
    }),
  );

/**
 * The current limit of every component that may only grow, as the lowest
 * value a new limit may take. Limits are in the units of `currentLimits`.
 */
export const getIncreaseOnlyFloors = (
  offering: Pick<PublicOfferingDetails, 'type' | 'components'>,
  plan: PlanWithComponents | null | undefined,
  currentLimits: Record<string, number>,
): Record<string, number> =>
  Object.fromEntries(
    (offering?.components ? getEffectiveComponents(offering, plan) : [])
      .filter(
        (component) =>
          component.limit_increase_only &&
          (component.billing_type === 'limit' || component.is_prepaid) &&
          typeof currentLimits?.[component.type] === 'number',
      )
      .map((component) => [component.type, currentLimits[component.type]]),
  );

/** Raises each component's minimum to its floor, where the floor is higher. */
export const applyLimitFloors = (
  limits: OfferingLimits,
  floors: Record<string, number>,
): OfferingLimits => {
  if (!Object.keys(floors).length) {
    return limits;
  }
  const result = { ...limits };
  for (const [type, floor] of Object.entries(floors)) {
    const current = result[type];
    result[type] = {
      min: Math.max(Number(current?.min) || 0, floor),
      max: current?.max,
    };
  }
  return result;
};

/**
 * The calendar months from `start` to `end`, as the backend prices a prepaid
 * period: whole months counted back from the end date, and the days left over
 * at the start as a fraction of the month they fall in. 0 for an ended period.
 */
const getCalendarMonths = (start: DateTime, end: DateTime): number => {
  const from = start.startOf('day');
  const to = end.startOf('day');
  if (to <= from) {
    return 0;
  }
  let whole = 0;
  while (to.minus({ months: whole + 1 }) >= from) {
    whole += 1;
  }
  const monthEnd = to.minus({ months: whole });
  const monthStart = to.minus({ months: whole + 1 });
  const days = monthEnd.diff(from, 'days').days;
  const monthDays = monthEnd.diff(monthStart, 'days').days;
  return whole + days / monthDays;
};

/**
 * The calendar months left of a term ending `endDate`, from `fromDate` or
 * today. Days are the backend's, which counts them in UTC: an order placed
 * late in the evening east of Greenwich is placed on the UTC day.
 */
export const getRemainingCalendarMonths = (
  endDate: string,
  fromDate?: string,
): number =>
  getCalendarMonths(
    fromDate ? DateTime.fromISO(fromDate, { zone: 'utc' }) : DateTime.utc(),
    DateTime.fromISO(endDate, { zone: 'utc' }),
  );

/** A month count for the `{count}` of a label: "7.23", "7,23" in German. */
export const formatMonths = (months: number | string): string =>
  formatUsageValue(months, false, 2);

export const getLimitChangeRequirements = (
  resource: Pick<Resource, 'limits' | 'current_usages'> &
    Partial<Pick<Resource, 'limit_usage'>>,
  offering: PublicOfferingDetails | Offering,
  plan?: PlanWithComponents | null,
) => {
  const limitParser = getFormLimitParser(offering.type);
  const limitSerializer = getFormLimitSerializer(offering.type);
  // Resolved for the plan: under a usage plan the builtin components take no limits.
  const components = getEffectiveComponents(offering, plan).filter(
    (component) => component.billing_type === 'limit' || component.is_prepaid,
  );
  const rawUsages = { ...(resource.current_usages || {}) };
  // Match the overview: period usage for limits, except live OpenStack quotas.
  if (offering.type !== TENANT_TYPE) {
    for (const component of components) {
      const limitUsage = resource.limit_usage?.[component.type];
      if (component.billing_type === 'limit' && limitUsage != null) {
        rawUsages[component.type] = limitUsage;
      }
    }
  }
  const usages = limitParser(rawUsages);
  const resourceLimits = limitParser(resource.limits);
  const limits: Record<string, number> = Object.fromEntries(
    components.map((component) => [
      component.type,
      resourceLimits[component.type] || 0,
    ]),
  );
  const offeringLimits = parseOfferingLimits(offering);
  return {
    limitSerializer,
    usages,
    limits,
    offeringLimits,
  };
};

export async function loadData(resource_uuid): Promise<FetchedData> {
  const resource = (
    await marketplaceResourcesRetrieve({
      path: { uuid: resource_uuid },
    })
  ).data;
  const offering = (
    await marketplaceResourcesOfferingRetrieve({
      path: { uuid: resource_uuid },
    })
  ).data;

  let plan: BasePublicPlan;
  try {
    const response = await marketplacePublicOfferingsPlansRetrieve({
      path: { uuid: resource.offering_uuid, plan_uuid: resource.plan_uuid },
    });
    plan = response.data;
  } catch {
    plan = offering.plans.find((p) => p.uuid === resource.plan_uuid);
  }
  if (!plan) {
    throw Error(`Plan with uuid of ${resource.plan_uuid} does not exist.`);
  }

  const { limitSerializer, usages, limits, offeringLimits } =
    getLimitChangeRequirements(resource, offering, plan);

  let concealBillingInfo = false;
  if (resource.project_uuid) {
    try {
      const project = (
        await projectsRetrieve({
          path: { uuid: resource.project_uuid },
          query: { field: ['customer_display_billing_info_in_projects'] },
        })
      ).data;
      concealBillingInfo =
        project?.customer_display_billing_info_in_projects === false;
    } catch {
      // If we can't fetch the project, don't conceal prices
    }
  }

  return {
    resource,
    offering,
    plan,
    limitSerializer,
    usages,
    limits,
    offeringLimits,
    initialValues: { limits },
    concealBillingInfo,
  };
}

/**
 * Period suffix appended to a formatted currency value, e.g. "$10 /mo".
 * Mirrors the convention used in OrderSummaryPlanRows so customers see the same
 * billing-cycle labels in the order summary and in the change-limits view.
 */
const getPriceSuffix = (chargeMode: ChargeMode): string => {
  switch (chargeMode) {
    case 'month':
      return translate(' /mo');
    case 'quarterly':
      return translate(' /quarter');
    case 'annual':
      return translate(' /year');
    case 'total':
      return translate(' one-time');
    case 'prepaid':
      return '';
  }
};

/** Per-group label used in the totals footer of the change-limits table. */
const getPeriodTotalLabel = (
  chargeMode: ChargeMode,
  remainingMonths?: number,
): string => {
  switch (chargeMode) {
    case 'month':
      return translate('Monthly total');
    case 'quarterly':
      return translate('Quarterly total');
    case 'annual':
      return translate('Annual total');
    case 'total':
      return translate('One-time total');
    case 'prepaid':
      return remainingMonths !== undefined && remainingMonths <= 0
        ? translate('Prepaid period expired')
        : translate('Total for remaining {count} months', {
            count: formatMonths(remainingMonths ?? 0),
          });
  }
};

/**
 * Pick the right multiplier from the plan_unit-derived array of periods so that
 * subTotal × multiplier matches the customer's actual billing cycle.
 *
 * `subTotal = plan.prices[component.type] × limit` is denominated in plan_unit
 * (per day for plan.unit='day', per month for plan.unit='month', etc.). To bill
 * monthly we need to scale by 30 for day-plans, by 1 for month-plans, etc.
 *
 * For `quarterly`/`total` there is no key in the existing periods table, so we
 * derive them from the monthly multiplier (3×) and 1× respectively. This matches
 * the convention used by OrderSummaryPlanRows for the order summary.
 */
const getPeriodMultiplier = (
  chargeMode: ChargeMode,
  periodKeys: string[],
  multipliers: number[],
): number => {
  if (chargeMode === 'total') return 1;
  const monthlyIdx = periodKeys.indexOf('monthly');
  const monthlyMult = monthlyIdx >= 0 ? multipliers[monthlyIdx] : 1;
  if (chargeMode === 'quarterly') return monthlyMult * 3;
  const targetKey = chargeMode === 'month' ? 'monthly' : chargeMode; // 'annual'
  const idx = periodKeys.indexOf(targetKey);
  return idx >= 0 ? multipliers[idx] : monthlyMult;
};

const resolveChargeMode = (component: {
  is_prepaid?: boolean;
  limit_period?: LimitPeriodEnum | string | null;
}): ChargeMode => {
  if (component.is_prepaid) return 'prepaid';
  switch (component.limit_period) {
    case 'month':
    case 'quarterly':
    case 'annual':
    case 'total':
      return component.limit_period;
    default:
      // No explicit limit_period — default to monthly billing, the most common case.
      return 'month';
  }
};

export const getLimitChangeData = (
  plan,
  offering,
  newLimits,
  currentLimits,
  usages,
  orderCanBeApproved,
  concealBillingInfo = false,
  resourceEndDate?: string,
  // Anchor for "remaining months", instead of the moment this happens to
  // render. Viewing an already-created order must show the same figure it
  // showed on day one -- omit this only for a live preview of a request that
  // doesn't exist yet, where "today" genuinely is the right anchor.
  remainingMonthsFrom?: string,
): StateProps => {
  const { multipliers, periodKeys } = getBillingPeriods(plan.unit);
  const offeringComponents = getEffectiveComponents(offering, plan).filter(
    (component) => component.billing_type === 'limit' || component.is_prepaid,
  );

  // Calendar months, as the backend prices a prepaid change.
  const remainingMonths = resourceEndDate
    ? getRemainingCalendarMonths(resourceEndDate, remainingMonthsFrom)
    : undefined;

  const components: ComponentRowType[] = offeringComponents.map((component) => {
    const chargeMode = resolveChargeMode(component);
    const price = plan.prices[component.type] || 0;
    const newLimit = newLimits[component.type] || 0;
    const currentLimit = currentLimits[component.type] || 0;
    const subTotal = price * newLimit;
    const changedLimit = newLimit - currentLimit;
    const changedSubTotal = price * changedLimit;

    const periodMultiplier =
      chargeMode === 'prepaid'
        ? (remainingMonths ?? 0)
        : getPeriodMultiplier(chargeMode, periodKeys, multipliers);

    const periodPrice = periodMultiplier * subTotal;
    const periodChangedPrice = periodMultiplier * changedSubTotal;

    return {
      type: component.type,
      name: component.name,
      measured_unit: component.measured_unit,
      is_boolean: component.is_boolean,
      limit_decimal_places: component.limit_decimal_places,
      usage: usages[component.type] || 0,
      limit: currentLimits[component.type],
      newLimit,
      subTotal,
      changedSubTotal,
      changedLimit,
      chargeMode,
      price: periodPrice,
      changedPrice: periodChangedPrice,
      priceSuffix:
        chargeMode === 'prepaid'
          ? remainingMonths !== undefined && remainingMonths > 0
            ? translate(' for remaining {count} months', {
                count: formatMonths(remainingMonths),
              })
            : ''
          : getPriceSuffix(chargeMode),
    };
  });

  // Group totals by chargeMode so a mixed offering (e.g. monthly + total)
  // does not collapse periods that are not commensurable.
  const periodTotalsMap = new Map<
    ChargeMode,
    {
      total: number;
      changedTotal: number;
    }
  >();
  for (const row of components) {
    const acc = periodTotalsMap.get(row.chargeMode) ?? {
      total: 0,
      changedTotal: 0,
    };
    acc.total += row.price;
    acc.changedTotal += row.changedPrice;
    periodTotalsMap.set(row.chargeMode, acc);
  }
  const periodTotals: PeriodTotalRow[] = Array.from(
    periodTotalsMap.entries(),
  ).map(([chargeMode, { total, changedTotal }]) => ({
    chargeMode,
    label: getPeriodTotalLabel(chargeMode, remainingMonths),
    total,
    changedTotal,
    priceSuffix: chargeMode === 'prepaid' ? '' : getPriceSuffix(chargeMode),
  }));

  const shouldConcealPrices =
    isFeatureVisible(MarketplaceFeatures.conceal_prices) || concealBillingInfo;
  return {
    components,
    periodTotals,
    orderCanBeApproved,
    offering,
    shouldConcealPrices,
    newLimits,
  };
};

/**
 * A prepaid component is charged once, for the months left, on the
 * difference: that charge is the figure to show, not the cost of the whole
 * new limit over the term. With the backend's quote, the charge is its line
 * net of the volume discount; until it arrives, the difference priced here,
 * without the discount.
 */
export const applyLimitChangeEstimate = (
  state: StateProps,
  estimate: LimitChangeEstimateResponse | undefined,
  /** Counted here, for the label until the quote arrives. */
  remainingMonths: number,
): StateProps => {
  const linesByType = Object.fromEntries(
    (estimate?.lines ?? []).map((line) => [line.component_type, line]),
  );
  const components = state.components.map((component) => {
    if (component.chargeMode !== 'prepaid') {
      return component;
    }
    const line = linesByType[component.type];
    const price = estimate
      ? line
        ? Number(line.total) - Number(line.discount_total)
        : 0
      : component.changedPrice;
    const movedEndDate =
      estimate &&
      !line &&
      component.changedLimit < 0 &&
      estimate.new_end_date &&
      estimate.new_end_date !== estimate.end_date
        ? estimate.new_end_date
        : undefined;
    return {
      ...component,
      price,
      changedPrice: 0,
      estimate: line,
      movedEndDate,
      unpriced: Boolean(
        estimate && !line && !movedEndDate && component.changedLimit !== 0,
      ),
      // The months the line was priced for, which a recorded quote keeps
      // even after the resource's end date has moved since.
      priceSuffix: line
        ? translate(' for {count} months, to {date}', {
            count: formatMonths(line.months_exact ?? line.months),
            date: formatDate(parseCalendarDate(line.period_end)),
          })
        : component.priceSuffix,
    };
  });
  const periodTotals = state.periodTotals.map((total) => {
    if (total.chargeMode !== 'prepaid') {
      return total;
    }
    const sum = estimate
      ? Number(estimate.total)
      : components
          .filter((c) => c.chargeMode === 'prepaid')
          .reduce((acc, c) => acc + c.price, 0);
    const count = formatMonths(
      estimate?.remaining_months_exact ??
        estimate?.remaining_months ??
        remainingMonths,
    );
    return {
      ...total,
      label:
        estimate &&
        Number(estimate.remaining_months_exact ?? estimate.remaining_months) <=
          0
          ? translate('Prepaid period expired')
          : sum < 0
            ? translate('Credit for remaining {count} months', { count })
            : translate('Charge for remaining {count} months', { count }),
      total: sum,
      changedTotal: 0,
    };
  });
  return { ...state, components, periodTotals };
};

interface RecordedCostLine {
  component_type: string;
  start: string;
  end: string;
  months: number;
  /** Calendar months the line was priced for; absent on older orders. */
  months_exact?: string;
  days?: number;
  current_limit: string;
  new_limit: string;
  quantity: string;
  unit_price: string;
  total: string;
  discount_percent: string;
  discount_total: string;
  discount_deferred: boolean;
}

/** Days from one calendar date to another; an older recorded line has none. */
const daysBetween = (start: string, end: string): number =>
  Math.max(
    0,
    Math.round(
      DateTime.fromISO(end, { zone: 'utc' })
        .diff(DateTime.fromISO(start, { zone: 'utc' }), 'days')
        .as('days'),
    ),
  );

/**
 * The quote a prepaid limit-change order recorded when it was placed, in the
 * shape the change-limits dialog reads, or undefined for an order without one
 * (placed before orders recorded it, or with no prepaid components).
 */
export const getRecordedLimitChangeQuote = (
  attributes: Record<string, any>,
  components: ReadonlyArray<{
    type: string;
    name?: string;
    measured_unit?: string;
  }>,
  /** The months left when the order was placed, for a quote with no lines. */
  monthsAtOrder: number,
): LimitChangeEstimateResponse | undefined => {
  const byType = Object.fromEntries(components.map((c) => [c.type, c]));
  const lines = attributes?.cost_lines as RecordedCostLine[] | undefined;
  if (!Array.isArray(lines) || attributes.action === 'renew') {
    return undefined;
  }
  const net = lines.reduce(
    (sum, line) => sum + Number(line.total) - Number(line.discount_total),
    0,
  );
  return {
    lines: lines.map((line) => ({
      component_type: line.component_type,
      component_name: byType[line.component_type]?.name ?? '',
      current_limit: Number(line.current_limit),
      new_limit: Number(line.new_limit),
      unit_price: line.unit_price,
      measured_unit: byType[line.component_type]?.measured_unit ?? '',
      period_start: line.start,
      period_end: line.end,
      months: line.months,
      months_exact: line.months_exact ?? String(line.months),
      days: line.days ?? daysBetween(line.start, line.end),
      quantity: line.quantity,
      total: line.total,
      discount_percent: line.discount_percent,
      discount_total: line.discount_total,
      discount_deferred: line.discount_deferred,
    })),
    remaining_months: lines[0]?.months ?? Math.ceil(monthsAtOrder),
    remaining_months_exact: String(
      lines[0]?.months_exact ?? lines[0]?.months ?? monthsAtOrder,
    ),
    remaining_days: lines[0]
      ? (lines[0].days ?? daysBetween(lines[0].start, lines[0].end))
      : 0,
    // The resource may already carry the new end date once the order is done,
    // so a moved end date is read from the order alone.
    end_date: null,
    new_end_date: attributes.new_end_date ?? null,
    discount_total: String(
      lines.reduce((sum, line) => sum + Number(line.discount_total), 0),
    ),
    total: String(net),
  };
};

/**
 * Whether an order is a prepaid limit change that recorded what it charges:
 * its cost is then that charge, not a per-period fee.
 */
export const isQuotedLimitChangeOrder = (order: {
  attributes?: unknown;
}): boolean => {
  const attributes = (order.attributes ?? {}) as Record<string, any>;
  return Array.isArray(attributes.cost_lines) && attributes.action !== 'renew';
};

/**
 * The cost change of a limit-change order that changes a one-time (TOTAL)
 * limit, labelled the way the change-limits dialog labels it: "+€5.00
 * one-time". An order that also changes a periodic limit shows one figure per
 * charge mode, as the dialog's totals group them, since one-time money and a
 * recurring fee do not add up to a single per-period figure.
 *
 * Undefined when the order changes no one-time limit: it keeps its figure per
 * plan unit. `costChange` is the order's own estimate of the change, shown
 * as is when every changed limit is one-time.
 */
export const getOneTimeLimitChangeCost = (
  state: Pick<StateProps, 'components' | 'periodTotals'>,
  costChange: number,
): string | undefined => {
  const modes = new Set(
    state.components
      .filter((component) => component.changedLimit !== 0)
      .map((component) => component.chargeMode),
  );
  if (!modes.has('total')) {
    return undefined;
  }
  if (modes.size === 1) {
    return defaultCurrency(costChange, false, true) + getPriceSuffix('total');
  }
  return state.periodTotals
    .filter((row) => modes.has(row.chargeMode))
    .map((row) =>
      row.chargeMode === 'prepaid'
        ? `${defaultCurrency(row.changedTotal, false, true)} (${row.label})`
        : defaultCurrency(row.changedTotal, false, true) + row.priceSuffix,
    )
    .join(', ');
};
