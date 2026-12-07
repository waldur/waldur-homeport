import { omitBy } from 'es-toolkit';
import {
  BillingUnit,
  PlanBillingMode,
  ProviderPlanDetailsRequest,
} from 'waldur-js-client';

import {
  cleanFixedSitesPolicy,
  isK8sConfigFieldType,
} from '@/marketplace/common/k8s-types';
import { isUniqueOptionFieldType } from '@/marketplace/common/optionErrors';
import { isPatternFieldType } from '@/marketplace/common/optionPattern';
import { isTransformFieldType } from '@/marketplace/common/optionTransform';
import { getFormLimitSerializer } from '@/marketplace/common/registry';
import { formatComponentSpendingLimitPeriods } from '@/marketplace/common/spendingLimits';

import { PlanFormData, OptionFormData } from './types';

export const formatPlan = (plan: PlanFormData) =>
  ({
    name: plan.name,
    unit: plan.unit.value as BillingUnit,
    unit_price: plan.unit_price ? String(plan.unit_price) : undefined,
    article_code: plan.article_code,
    description: plan.description,
    // Only offerings with builtin components show the selector; leave the
    // field out otherwise so the backend keeps its default.
    ...(plan.billing_mode?.value
      ? { billing_mode: plan.billing_mode.value as PlanBillingMode }
      : {}),
  }) as ProviderPlanDetailsRequest;

const CIDR_POLICY_KEYS = [
  'ip_version',
  'prefix_length_min',
  'prefix_length_max',
  'allowed_ranges',
  'excluded_ranges',
  'multiple',
  'max_items',
];

const OPTION_POLICY_KEYS: Record<string, string[]> = {
  cidr: CIDR_POLICY_KEYS,
  secret: [
    'secret_source',
    'customer_can_reveal',
    'min_length',
    'max_length',
    'multiline',
  ],
  ipsec_vpn_config: [
    'ikev1_allowed',
    'allow_private_peer',
    'provider_gateway_ip',
    'provider_local_subnets',
    'remote_subnets',
    'no_overlap_with',
    'phase1',
    'phase2',
  ],
};

/**
 * A policy without unset entries: undefined, null, blank, empty lists and
 * objects. A null kept as a default is "no PFS" (phase 2's pfs_group), and a
 * null inside a list of groups allows it, so those stay.
 */
const cleanPolicy = (
  value: Record<string, any>,
): Record<string, any> | null => {
  const kept = Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) => {
      if (item === null) {
        return key === 'pfs_group' ? [[key, item]] : [];
      }
      if (item === undefined || item === '') {
        return [];
      }
      if (Array.isArray(item)) {
        return item.length ? [[key, item]] : [];
      }
      if (typeof item === 'object') {
        const nested = cleanPolicy(item);
        return nested ? [[key, nested]] : [];
      }
      return [[key, item]];
    }),
  );
  return Object.keys(kept).length ? kept : null;
};

export const formatOption = (option: OptionFormData) => {
  const {
    type,
    choices,
    cascade_config,
    component_multiplier_config,
    component_formula_config,
    component_sum_config,
    default_configs,
    resource_reference_config,
    visible_if,
    unique,
    pattern,
    pattern_error,
    transform,
    display_limit_config,
    group,
    ...rest
  } = option;
  const item: any = {
    type: type.value,
    ...rest,
  };

  // An input without a group is in Main, so Main is not written out.
  if (group && group !== 'main') {
    item.group = group;
  }

  // Split comma-separated list, strip spaces, omit empty items
  if (choices) {
    item.choices = choices
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .sort();
  }

  // Handle cascade_config for conditional_cascade type
  if (cascade_config && item.type === 'conditional_cascade') {
    item.cascade_config = cascade_config;
  }

  // Handle component_multiplier_config for component_multiplier type
  if (component_multiplier_config && item.type === 'component_multiplier') {
    item.component_multiplier_config = component_multiplier_config;
  }

  // Only an integer option can be shown as a component's limit; a cleared
  // component, or one left behind by a type change, must not be sent.
  if (item.type === 'integer' && display_limit_config?.component_type) {
    item.display_limit_config = {
      component_type: display_limit_config.component_type,
    };
  }

  if (component_formula_config && item.type === 'component_formula') {
    item.component_formula_config = component_formula_config;
  }

  if (component_sum_config && item.type === 'component_sum') {
    item.component_sum_config = component_sum_config;
  }

  // Unset settings are left to the server's defaults (project, OK, one).
  if (resource_reference_config && item.type === 'resource_reference') {
    item.resource_reference_config = omitBy(
      resource_reference_config,
      (value) =>
        value === null ||
        value === undefined ||
        (Array.isArray(value) && value.length === 0),
    );
  }

  // A secret has no default value; the server refuses one, which a type
  // change from a string would otherwise leave behind.
  if (item.type === 'secret') {
    delete item.default;
  }

  // A sum has nothing to fill in; a Required ticked under another type would
  // make the order form impossible to submit.
  if (item.type === 'component_sum') {
    item.required = false;
  }

  // Handle default_configs for K8s config types
  if (default_configs && isK8sConfigFieldType(item.type)) {
    // A cleared setting (for example topology_mode set back to "the customer
    // chooses") must disappear rather than reach the backend as null.
    // The provider's sites are kept only while the provider fixes them.
    item.default_configs = cleanFixedSitesPolicy(
      omitBy(default_configs, (value) => value == null),
    );
  }

  // A network or secret option's policy: only its own keys, without what a cleared
  // field leaves behind, which the server would refuse.
  const policyKeys = OPTION_POLICY_KEYS[item.type];
  if (default_configs && policyKeys) {
    const kept = cleanPolicy(
      Object.fromEntries(
        Object.entries(default_configs).filter(([key]) =>
          policyKeys.includes(key),
        ),
      ),
    );
    if (kept) {
      item.default_configs = kept;
    }
  }

  // Handle validators for cross-field validation
  if (rest.validators && Array.isArray(rest.validators)) {
    const validValidators = rest.validators.filter(
      (v) => v.type && v.target_field,
    );
    if (validValidators.length > 0) {
      item.validators = validValidators.map((v) => ({
        type: typeof v.type === 'object' ? v.type.value : v.type,
        target_field:
          typeof v.target_field === 'object'
            ? v.target_field.value
            : v.target_field,
      }));
    }
  }

  // A rule without a referenced option is an unfinished one; drop it. A
  // "has a value" rule has no values to send.
  if (visible_if?.field && visible_if.operator === 'not_empty') {
    item.visible_if = { field: visible_if.field, operator: 'not_empty' };
  } else if (visible_if?.field && visible_if.values?.length) {
    item.visible_if = { field: visible_if.field, values: visible_if.values };
  }

  // Mastermind rejects the flag on other types, so one left behind by a type
  // change must not be sent.
  if (unique && isUniqueOptionFieldType(item.type)) {
    item.unique = true;
  }

  // Mastermind rejects a pattern on other types, and pattern_error without a
  // pattern, so a pattern left behind by a type change or a cleared field
  // must not be sent.
  if (pattern && isPatternFieldType(item.type)) {
    item.pattern = pattern;
    if (pattern_error) {
      item.pattern_error = pattern_error;
    }
  }

  // Mastermind rejects a transform on other types. Cleared fields are left
  // out, and a transform with nothing set is not sent at all, so an option
  // whose transform was cleared loses it.
  if (transform && isTransformFieldType(item.type)) {
    const kept = omitBy(transform, (value) => value == null || value === '');
    if (Object.keys(kept).length) {
      item.transform = kept;
    }
  }

  return item;
};

const getBillingTypeValue = (option) =>
  typeof option === 'object' ? option.value : option;

// The settings the component form shows only for a prepaid component.
const PREPAID_SETTINGS = [
  'min_prepaid_duration',
  'max_prepaid_duration',
  'prepaid_duration_step',
  'min_renewal_duration',
  'max_renewal_duration',
  'renewal_duration_step',
  'overage_component',
];

/**
 * A formatted component without the prepaid settings the form no longer
 * shows, which the backend would refuse.
 *
 * Only a one-time component can be prepaid, and only for it does the form
 * show the prepaid settings. A component moved to another type therefore stops
 * being prepaid, unless it keeps the type it was saved with: one made prepaid
 * under another type before that rule stays as it is. A component that is not
 * prepaid carries no prepaid settings.
 */
export const dropHiddenPrepaidSettings = <
  T extends { billing_type?: string; is_prepaid?: boolean },
>(
  component: T,
  savedBillingType?: string,
): T => {
  const isPrepaid =
    component.is_prepaid &&
    (component.billing_type === 'one' ||
      component.billing_type === savedBillingType);
  if (isPrepaid) {
    return component;
  }
  return {
    ...component,
    is_prepaid: false,
    ...Object.fromEntries(PREPAID_SETTINGS.map((name) => [name, null])),
  };
};

/**
 * Whether the form offers the increase-only switch for a component: one whose
 * limit the customer sets, with a minimum and maximum of its own.
 */
const showsIncreaseOnly = (component: {
  billing_type?: string;
  is_boolean?: boolean;
  is_prepaid?: boolean;
}): boolean =>
  (component.billing_type === 'limit' && !component.is_boolean) ||
  (component.billing_type === 'one' && Boolean(component.is_prepaid));

/**
 * A formatted component with the increase-only switch cleared where the form
 * does not show it, so that a restriction the provider can no longer see is
 * not left behind.
 */
export const dropHiddenIncreaseOnly = <
  T extends {
    billing_type?: string;
    is_boolean?: boolean;
    is_prepaid?: boolean;
    limit_increase_only?: boolean;
  },
>(
  component: T,
): T => ({
  ...component,
  limit_increase_only:
    showsIncreaseOnly(component) && Boolean(component.limit_increase_only),
});

export const formatComponent = (formData, offering?) => {
  // The dialog's own switch; the API reads the periods it leaves ticked.
  const { spending_limits_enabled, ...component } = formData;
  const limitSerializer = offering
    ? getFormLimitSerializer(offering.type)
    : (x) => x;
  const billingType = getBillingTypeValue(component.billing_type);
  return {
    ...component,
    billing_type: billingType,
    spending_limit_periods: formatComponentSpendingLimitPeriods(
      spending_limits_enabled,
      component.spending_limit_periods,
      billingType,
    ),
    limit_period: component.limit_period ? component.limit_period.value : null,
    min_value: limitSerializer({ [component.type]: component.min_value })[
      component.type
    ],
    max_value: limitSerializer({ [component.type]: component.max_value })[
      component.type
    ],
    limit_amount: limitSerializer({ [component.type]: component.limit_amount })[
      component.type
    ],
    uuid: component.uuid,
  };
};
