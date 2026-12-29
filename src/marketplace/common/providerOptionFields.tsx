import { OfferingOptions, ReleaseStabilityEnum } from 'waldur-js-client';

import { OptionFieldRegistry } from 'waldur-marketplace';

import { AsyncSelectField } from '@/form/select/AsyncSelectField';
import { translate } from '@/i18n';
import { ReleaseOptionField } from '@/marketplace/releases/ReleaseOptionField';

import { validateIpsecValue } from './ipsecVpn';
import { IpsecVpnConfigField } from './IpsecVpnConfigField';
import { validateMultiDatacenterConfiguration } from './k8s-types';
import { K8sClusterConfigurationForm } from './K8sClusterConfigurationForm';
import { validateEgressRules } from './k8sEgressRules';
import { K8sEgressRulesOptionField } from './K8sEgressRulesOptionField';
import {
  ResourceReferenceField,
  validateResourceReference,
} from './ResourceReferenceField';
import { SecretOptionField } from './SecretOptionField';
import { validateSecretValue } from './secretOptions';
import { StorageFolderManagerField } from './StorageFolderManagerField';
import { DeployFormData } from './types';

// Validator for K8s configuration fields - returns array for proper tooltip formatting
const validateK8sConfig = (value, defaultConfigs?) => {
  if (!value) return undefined;
  const errors = validateMultiDatacenterConfiguration(value, defaultConfigs);
  if (errors.length > 0) {
    return errors;
  }
  return undefined;
};

/**
 * The K8s forms render their own titled card (`K8sOptionCard`), so the enclosing
 * `FormGroup` must not draw a label row of its own — otherwise the option shows
 * up as a stray asterisk and help icon with no field name next to them.
 */
const getK8sValidator = (option) => (value) => {
  const errors = [
    ...((option.required && validateK8sConfig(value, option.default_configs)) ||
      []),
    // Egress rules are checked whether or not the option is required: the
    // server refuses invalid ones, and the card shows why.
    ...validateEgressRules(value?.egress_rules, option.default_configs),
  ];
  return errors.length ? errors : undefined;
};

const getK8sParams = (
  option,
  key: string,
  offeringUuid?: string,
  projectUuid?: string,
  customerUuid?: string,
) => ({
  hideLabel: true,
  // The generic `FormFieldError` only renders once a field is touched, and
  // these forms never blur an input; `K8sOptionCard` renders `meta.error`.
  hideError: true,
  field: option,
  // Cluster completeness (infrastructure and flavour per node group) is only
  // enforced when the provider marked the option mandatory. An optional K8s
  // option must never block the form — and since `OptionsForm` is also used by
  // the resource option dialogs, which have no place to surface a blocked
  // submit, that would leave every other option in the form unsavable too.
  validate: getK8sValidator(option),
  // Where the sites a provider fixed are looked up.
  optionName: key,
  offeringUuid,
  // Whose VPCs are offered when the customer picks existing ones.
  projectUuid,
  // The organisation ordering, whose sites it may order.
  customerUuid,
});

/**
 * Checks an IPsec value as the server will. The networks it must not overlap
 * are other options' values: those on the form, or, in a dialog that edits
 * the one option, the resource's stored ones (`networkContext`).
 */
const getIpsecValidator =
  (option, optionLabels: Record<string, string>) => (value, allValues?) => {
    if (!value && !option.required) {
      return undefined;
    }
    return validateIpsecValue(value || undefined, option.default_configs, {
      overlapValues: {
        ...allValues?.networkContext,
        ...allValues?.attributes,
      },
      optionLabels,
    });
  };

/**
 * Labels of the options an IPsec option may name: those of the form, and
 * those the caller knows of, such as the offering's other options when a
 * dialog edits one option of a resource.
 */
const getOptionLabels = (
  options?: OfferingOptions,
  known?: Record<string, string>,
) => ({
  ...Object.fromEntries(
    Object.entries(options?.options || {}).map(([name, other]) => [
      name,
      other?.label || name,
    ]),
  ),
  ...known,
});

export interface ProviderOptionContext {
  options?: OfferingOptions;
  optionLabels?: Record<string, string>;
  // The offering whose options these are.
  offeringUuid?: string;
  // The project ordered for, on the order form.
  projectUuid?: string;
  // A provider's form (an order's approval): references are listed
  // through the provider's view of the resources.
  providerSide?: boolean;
  // The least stable release the offering lets an order name.
  releaseMinimumStability?: ReleaseStabilityEnum | null;
}

/**
 * The fields of the option types waldur-marketplace has none for: those tied
 * to a provider, and those that look up the portal's own data.
 */
export const getProviderOptionFields = (
  customer: Pick<DeployFormData['customer'], 'uuid'> | null | undefined,
  loaders?: any,
  context: ProviderOptionContext = {},
): OptionFieldRegistry => ({
  // Existing resources of the provider's listed offerings, in the order's
  // project or organization.
  resource_reference: (option, key) => ({
    OptionField: ResourceReferenceField,
    params: {
      // Not keyed on the project or organization: the field clears its
      // value itself when they change.
      key,
      config: option.resource_reference_config,
      projectUuid: context.projectUuid,
      customerUuid: customer?.uuid,
      providerSide: context.providerSide,
      validate: validateResourceReference(
        option.resource_reference_config,
        Boolean(option.required),
      ),
    },
  }),
  select_openstack_tenant: (option, key) => ({
    OptionField: AsyncSelectField,
    params: {
      key: key + '-' + customer?.uuid,
      loadOptions: loaders?.loadTenants,
      getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
      getOptionValue: (option) => option.backend_id,
      placeholder: translate('Select tenant...'),
    },
  }),
  select_multiple_openstack_tenants: (option, key) => ({
    OptionField: AsyncSelectField,
    params: {
      key: key + '-' + customer?.uuid,
      loadOptions: loaders?.loadTenants,
      getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
      getOptionValue: (option) => option.backend_id,
      placeholder: translate('Select tenants...'),
      isMulti: true,
    },
  }),
  select_openstack_instance: (option, key) => ({
    OptionField: AsyncSelectField,
    params: {
      key: key + '-' + customer?.uuid,
      loadOptions: loaders?.loadInstances,
      getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
      getOptionValue: (option) => option.backend_id,
      placeholder: translate('Select instance...'),
    },
  }),
  select_multiple_openstack_instances: (option, key) => ({
    OptionField: AsyncSelectField,
    params: {
      key: key + '-' + customer?.uuid,
      loadOptions: loaders?.loadInstances,
      getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
      getOptionValue: (option) => option.backend_id,
      placeholder: translate('Select instance...'),
      isMulti: true,
    },
  }),
  storage_folder_manager: (option) => ({
    OptionField: StorageFolderManagerField,
    params: {
      field: option,
    },
  }),
  // The topology comes from default_configs.topology_mode.
  k8s_cluster_config: (option, key) => ({
    OptionField: K8sClusterConfigurationForm,
    params: getK8sParams(
      option,
      key,
      context.offeringUuid,
      context.projectUuid,
      customer?.uuid,
    ),
  }),
  // A resource option: the egress rules of an existing cluster.
  k8s_egress_rules: (option) => ({
    OptionField: K8sEgressRulesOptionField,
    params: {
      hideLabel: true,
      // Shown in the section itself: its inputs never blur the field.
      hideError: true,
      field: option,
      validate: (value) => {
        const errors = validateEgressRules(value, option.default_configs);
        return errors.length ? errors : undefined;
      },
    },
  }),
  secret: (option) => ({
    OptionField: SecretOptionField,
    params: {
      field: option,
      validate: (value) => validateSecretValue(value, option.default_configs),
    },
    withFormRules: true,
  }),
  // The release the order asks for, under its reserved name.
  release: (option) => ({
    OptionField: ReleaseOptionField,
    params: {
      offeringUuid: context.offeringUuid,
      minimumStability: context.releaseMinimumStability,
      releaseLabel: option.label,
      isRequired: Boolean(option.required),
    },
  }),
  ipsec_vpn_config: (option) => ({
    OptionField: IpsecVpnConfigField,
    params: {
      // It renders its own titled card and the errors next to each input.
      hideLabel: true,
      hideError: true,
      field: option,
      optionLabels: getOptionLabels(context.options, context.optionLabels),
      validate: getIpsecValidator(
        option,
        getOptionLabels(context.options, context.optionLabels),
      ),
    },
    withFormRules: true,
  }),
});
