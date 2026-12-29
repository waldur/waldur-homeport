import { translate } from 'waldur-i18n-runtime';
import {
  BasePublicPlan,
  OfferingComponent,
  PlanBillingMode,
  PublicOfferingDetails,
} from 'waldur-js-client';

import { getEffectiveComponents } from './effectiveComponents';

/** How a plan bills, as shown to people: the resolved outcome, not the setting. */
export type PlanBilling = 'limit' | 'usage' | 'prepaid' | 'mixed' | 'fixed';

const PLAN_BILLING_VALUES: ReadonlySet<string> = new Set([
  'limit',
  'usage',
  'prepaid',
  'mixed',
  'fixed',
]);

/**
 * Narrow a billing word the backend sent (order.old_plan_billing_mode and
 * friends) to a value the UI knows how to render; anything else is null so a
 * new backend value never renders an empty badge.
 */
export const toPlanBilling = (
  value: string | null | undefined,
): PlanBilling | null =>
  value && PLAN_BILLING_VALUES.has(value) ? (value as PlanBilling) : null;

const classify = (components: OfferingComponent[]): PlanBilling | null => {
  if (components.length === 0) return null;
  const types = new Set(
    components.map((c) =>
      c.billing_type === 'one' && c.is_prepaid ? 'prepaid' : c.billing_type,
    ),
  );
  if (types.size === 1) {
    const [only] = types;
    if (only === 'limit') return 'limit';
    if (only === 'usage') return 'usage';
    if (only === 'prepaid') return 'prepaid';
  }
  if (types.has('limit') || types.has('usage') || types.has('prepaid')) {
    return 'mixed';
  }
  // Only fixed, one-time or on-switch components: a fixed price.
  return 'fixed';
};

/**
 * The billing of a plan: its explicit mode when set, otherwise inferred from
 * the effective builtin components, or from every component when the offering
 * has no builtin ones.
 */
export const getPlanBillingMode = (
  offering: Pick<PublicOfferingDetails, 'type' | 'components'>,
  plan?:
    | (Pick<BasePublicPlan, 'components'> & { billing_mode?: PlanBillingMode })
    | null,
): PlanBilling | null => {
  if (!plan) return null;
  if (plan.billing_mode && plan.billing_mode !== 'inherit') {
    return plan.billing_mode;
  }
  const components = getEffectiveComponents(offering, plan);
  const builtins = components.filter((c) => c.is_builtin);
  return classify(builtins.length ? builtins : components);
};

/**
 * The period a limit-based plan bills its limits for. `mixed` when its limit
 * components do not share one.
 */
/**
 * `unknown`: the plan could not be found among the offering's plans (it may be
 * hidden from this user), so the period isn't known and none is named.
 */
export type PlanLimitPeriod =
  'month' | 'quarterly' | 'annual' | 'total' | 'mixed' | 'unknown';

const toLimitPeriod = (
  value: string | null | undefined,
): Exclude<PlanLimitPeriod, 'mixed'> =>
  value === 'quarterly' || value === 'annual' || value === 'total'
    ? value
    : // Unset bills monthly, as the backend does.
      'month';

/**
 * The period a plan bills its limits for. An explicit limit-based plan bills
 * them monthly: the backend forces the period of its components to a month.
 * A plan that inherits its billing bills them for the period its limit
 * components share, taken from the same components `getPlanBillingMode`
 * classifies; `mixed` when they differ.
 */
export const getPlanLimitPeriod = (
  offering: Pick<PublicOfferingDetails, 'type' | 'components'>,
  plan?:
    | (Pick<BasePublicPlan, 'components'> & { billing_mode?: PlanBillingMode })
    | null,
): PlanLimitPeriod => {
  if (!plan || (plan.billing_mode && plan.billing_mode !== 'inherit')) {
    return 'month';
  }
  const components = getEffectiveComponents(offering, plan);
  const builtins = components.filter((c) => c.is_builtin);
  const periods = new Set(
    (builtins.length ? builtins : components)
      .filter((c) => c.billing_type === 'limit')
      .map((c) => toLimitPeriod(c.limit_period)),
  );
  if (periods.size > 1) return 'mixed';
  const [only] = periods;
  return only ?? 'month';
};

/**
 * How a plan bills, as shown to people. A limit-based plan names the period
 * it bills its limits for when `limitPeriod` is given (see
 * `getPlanLimitPeriod`); without it, it reads as monthly, which is what an
 * explicit limit-based plan is.
 */
export const getPlanBillingModeLabel = (
  mode: PlanBilling | null,
  limitPeriod?: PlanLimitPeriod,
): string => {
  switch (mode) {
    case 'limit':
      switch (limitPeriod) {
        case 'total':
          return translate('Limit-based (one-time)');
        case 'quarterly':
          return translate('Limit-based (quarterly)');
        case 'annual':
          return translate('Limit-based (annual)');
        case 'mixed':
        case 'unknown':
          return translate('Limit-based');
        default:
          return translate('Limit-based (monthly)');
      }
    case 'usage':
      return translate('Usage-based');
    case 'prepaid':
      return translate('Prepaid');
    case 'mixed':
      return translate('Mixed');
    case 'fixed':
      return translate('Fixed price');
    default:
      return '';
  }
};

/**
 * `getPlanLimitPeriod` for one of the offering's plans, by its uuid. Undefined
 * without an offering, so a label then falls back to its plain wording.
 */
export const getOfferingPlanLimitPeriod = (
  offering:
    | (Pick<PublicOfferingDetails, 'type' | 'components'> & {
        plans?: Array<
          Pick<BasePublicPlan, 'uuid' | 'components'> & {
            billing_mode?: PlanBillingMode;
          }
        >;
      })
    | null
    | undefined,
  planUuid: string | null | undefined,
): PlanLimitPeriod | undefined => {
  if (!offering) return undefined;
  // An order may send a plan uuid with dashes, an offering's plans without.
  const plain = (uuid: string | null | undefined) =>
    uuid?.replace(/-/g, '').toLowerCase();
  const plan = planUuid
    ? offering.plans?.find((item) => plain(item.uuid) === plain(planUuid))
    : undefined;
  // Offering plans are filtered by organization group for non-staff users,
  // so a plan of an order can be missing: name no period rather than guess.
  return plan ? getPlanLimitPeriod(offering, plan) : 'unknown';
};

/** The label of a plan's billing, resolved against its offering. */
export const getPlanBillingLabel = (
  offering: Pick<PublicOfferingDetails, 'type' | 'components'>,
  plan?:
    | (Pick<BasePublicPlan, 'components'> & { billing_mode?: PlanBillingMode })
    | null,
): string =>
  getPlanBillingModeLabel(
    getPlanBillingMode(offering, plan),
    getPlanLimitPeriod(offering, plan),
  );

export const getPlanBillingModeOptions = (): Array<{
  value: PlanBillingMode;
  label: string;
  description: string;
}> => [
  {
    value: 'inherit',
    label: translate('Inherit from components'),
    description: translate(
      'Builtin components are billed as configured on the Components tab.',
    ),
  },
  {
    value: 'limit',
    label: translate('Limit-based (monthly)'),
    description: translate(
      'Customers are billed monthly based on reserved limits.',
    ),
  },
  {
    value: 'usage',
    label: translate('Usage-based'),
    description: translate(
      'Customers are billed for actual consumption, for example per core-hour. No limits are requested when ordering.',
    ),
  },
];

/** Whether the plan-level mode applies: only offerings with builtin components. */
export const offeringHasBuiltinComponents = (offering?: {
  components?: ReadonlyArray<{ is_builtin?: boolean }>;
}): boolean => Boolean(offering?.components?.some((c) => c.is_builtin));

/**
 * Whether the offering charges its builtin components upfront.
 *
 * Prepaid is a property of the component, not a plan mode: a plan set to
 * limit-based or usage-based resolves those components to something that is not
 * prepaid, which would quietly stop charging the subscription upfront. The
 * backend refuses such a plan; the form hides the choice so it is never offered.
 */
export const offeringHasPrepaidBuiltins = (offering?: {
  components?: ReadonlyArray<{ is_builtin?: boolean; is_prepaid?: boolean }>;
}): boolean =>
  Boolean(offering?.components?.some((c) => c.is_builtin && c.is_prepaid));

/** Billing mode of a resource, from the resolved flags the backend exposes. */
export const getResourceBillingMode = (resource: {
  is_usage_based?: boolean;
  is_limit_based?: boolean;
}): PlanBilling | null => {
  if (resource.is_usage_based && resource.is_limit_based) return 'mixed';
  if (resource.is_usage_based) return 'usage';
  if (resource.is_limit_based) return 'limit';
  return null;
};
