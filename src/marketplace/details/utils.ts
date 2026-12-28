import { Offering, OrderCreateRequest } from 'waldur-js-client';

import { isK8sConfigFieldType } from '@/marketplace/common/k8s-types';
import { getHiddenOptionKeys } from '@/marketplace/common/optionVisibility';
import {
  getFormLimitSerializer,
  getFormSerializer,
} from '@/marketplace/common/registry';
import { formatSpendingLimits } from '@/marketplace/common/spendingLimits';
import { RELEASE_ATTRIBUTE } from '@/marketplace/releases/utils';

import { DeployFormData } from '../common/types';

import { getEffectiveComponents } from './plan/effectiveComponents';

const formatLimits = (offering: Offering, formData: DeployFormData) => {
  let limits = {};
  if (!formData.limits) {
    return limits;
  }
  if (formData.plan && formData.plan.quotas) {
    const planQuotas = formData.plan.quotas;
    const limitedComponents = offering.components
      .filter((c) => c.billing_type === 'limit')
      .map((c) => c.type);
    // Filter out disabled plan quotas
    limits = Object.keys(planQuotas).reduce(
      (acc, key) =>
        limitedComponents.includes(key)
          ? { ...acc, [key]: planQuotas[key] }
          : acc,
      {},
    );
  }
  const limitSerializer = getFormLimitSerializer(offering.type);
  limits = {
    ...limits,
    ...limitSerializer(formData.limits),
  };
  return limits;
};

// OpenStack tenant/instance async selects store the whole option object; the
// backend expects the backend_id string. Fall back to `value` for any legacy
// {value,label} shape and pass primitives through unchanged.
const toBackendId = (value) =>
  value && typeof value === 'object'
    ? (value.backend_id ?? value.value)
    : value;

const formatAttributes = (
  offering: Offering,
  formData: DeployFormData,
): OrderCreateRequest['attributes'] => {
  if (!formData.attributes) {
    return {} as any;
  }
  const serializer = getFormSerializer(offering.type);
  const attributes = serializer(formData.attributes, offering);
  const newAttributes = {} as OrderCreateRequest['attributes'];
  // Options hidden by a visible_if rule are not submitted; the backend would
  // drop them anyway.
  const hiddenKeys = getHiddenOptionKeys(
    offering.options?.options,
    formData.attributes,
  );

  for (const [key, value] of Object.entries(attributes)) {
    if (hiddenKeys.has(key)) {
      continue;
    }
    const optionConfig = offering.options?.options?.[key];

    if (optionConfig?.type === 'conditional_cascade') {
      // For conditional cascade fields, keep the whole object
      newAttributes[key] = value;
    } else if (optionConfig?.type === 'component_multiplier') {
      // Submitted as entered; the server stores it as an attribute and does
      // not derive a limit from it (component_formula options do that).
      newAttributes[key] = value;
    } else if (
      optionConfig?.type === 'storage_folder_manager' ||
      optionConfig?.type === 'ipsec_vpn_config'
    ) {
      // Keep the whole object structure.
      newAttributes[key] = value;
    } else if (isK8sConfigFieldType(optionConfig?.type)) {
      // For K8s config, parse JSON string if needed
      newAttributes[key] =
        typeof value === 'string' ? JSON.parse(value) : value;
    } else if (
      optionConfig?.type === 'select_openstack_tenant' ||
      optionConfig?.type === 'select_openstack_instance'
    ) {
      // The async select stores the whole option object; the backend expects
      // the backend_id string. Sending the object drops the value (backend_id
      // is not under `value`) or fails validation.
      newAttributes[key] = toBackendId(value);
    } else if (
      optionConfig?.type === 'select_multiple_openstack_tenants' ||
      optionConfig?.type === 'select_multiple_openstack_instances'
    ) {
      // Multi async selects store an array of option objects; the backend
      // expects an array of backend_id strings.
      newAttributes[key] = Array.isArray(value)
        ? value.map(toBackendId)
        : value;
    } else if (typeof value === 'object' && !Array.isArray(value)) {
      if (optionConfig) {
        // For offering option select fields, extract the value property
        newAttributes[key] = value['value'];
      } else {
        // For serializer output (e.g. server_group: { url: "..." }), pass through as-is
        newAttributes[key] = value;
      }
    } else {
      // For primitive values, use as-is
      newAttributes[key] = value;
    }
  }
  return newAttributes;
};

// Only the components the chosen plan bills on usage take spending limits;
// left out entirely when none are set, so other orders are unchanged.
const formatOrderSpendingLimits = (
  offering: Offering,
  formData: DeployFormData,
): Pick<OrderCreateRequest, 'spending_limits'> => {
  if (!formData.spending_limits || !offering.components) {
    return {};
  }
  const spendingLimits = formatSpendingLimits(
    formData.spending_limits,
    getEffectiveComponents(offering, formData.plan),
  );
  return Object.keys(spendingLimits).length > 0
    ? { spending_limits: spendingLimits }
    : {};
};

// Only an offering that publishes releases takes one, in the attribute the
// backend reserves for it.
const withoutUnpublishedRelease = (
  offering: Offering,
  attributes: OrderCreateRequest['attributes'],
) => {
  if (offering.plugin_options?.releases_enabled) {
    return attributes;
  }
  const { [RELEASE_ATTRIBUTE]: _release, ...rest } = attributes as Record<
    string,
    unknown
  >;
  return rest as OrderCreateRequest['attributes'];
};

export const formatOrderForCreate = (
  offering: Offering,
  formData: DeployFormData,
) => ({
  offering: offering.url,
  project: formData?.project?.url || offering.project,
  plan: formData?.plan?.url,
  attributes: withoutUnpublishedRelease(
    offering,
    formatAttributes(offering, formData),
  ),
  limits: formatLimits(offering, formData),
  ...formatOrderSpendingLimits(offering, formData),
  // Offering terms are accepted by the project team before they get access,
  // not by whoever places the order. Sending accepting_terms_of_service
  // would record the orderer as consenting.
  start_date: formData.start_date,
});
