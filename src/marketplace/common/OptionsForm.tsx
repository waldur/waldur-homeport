import { FC, useCallback, useEffect, useMemo } from 'react';
import { Field, useForm, useFormState } from 'react-final-form';
import {
  OfferingOptions,
  OptionGroupEnum,
  ReleaseStabilityEnum,
} from 'waldur-js-client';

import {
  AttributeValidator,
  composeValidators,
  greaterThanField,
  greaterThanOrEqualField,
  lessThanField,
  lessThanOrEqualField,
  required,
} from '@/core/validators';
import {
  FormGroup,
  NumberField,
  SelectField,
  StringField,
  TextField,
} from '@/form';
import { DateField } from '@/form/DateField';
import { FormFieldError } from '@/form/FormFieldError';
import { FormGroupProps } from '@/form/FormGroup';
import { AsyncSelectField } from '@/form/select/AsyncSelectField';
import { SelectMultiBooleanGroup } from '@/form/SelectMultiBooleanGroup';
import { SwitchField } from '@/form/SwitchField';
import { TimeSelectField } from '@/form/TimeSelectField';
import { translate } from '@/i18n';
import { formatIntField, parseIntField } from '@/marketplace/common/utils';
import { ReleaseOptionField } from '@/marketplace/releases/ReleaseOptionField';
import { INSTANCE_TYPE, TENANT_TYPE } from '@/openstack/constants';
import { useCustomer } from '@/workspace/hooks';

import { CidrOptionField } from './CidrOptionField';
import { validateCidrValue } from './cidrOptions';
import { ComponentMultiplierField } from './ComponentMultiplierField';
import { ConditionalCascadeField } from './ConditionalCascadeField';
import {
  ComponentFormulaField,
  componentFormulaParams,
  ComponentSumField,
} from './DerivedLimitFields';
import {
  getComponentsByType,
  getDerivedLimitBoundsError,
  getFormulaInputError,
} from './derivedLimits';
import { fetchOpenstackOptions } from './fetchOpenstackOptions';
import { validateIpsecValue } from './ipsecVpn';
import { IpsecVpnConfigField } from './IpsecVpnConfigField';
import { validateMultiDatacenterConfiguration } from './k8s-types';
import { K8sClusterConfigurationForm } from './K8sClusterConfigurationForm';
import { validateEgressRules } from './k8sEgressRules';
import { K8sEgressRulesOptionField } from './K8sEgressRulesOptionField';
import { ALL_MODELS } from './modelSelection';
import { ModelSelectionField } from './ModelSelectionField';
import { getOptionGroup } from './optionGroups';
import { getOptionPatternValidator } from './optionPattern';
import { isProvidedSecret, isRequiredOptionInput } from './optionRequired';
import { getOptionTransformValidator } from './optionTransform';
import { OptionTransformPreview } from './OptionTransformPreview';
import { getHiddenOptionKeys } from './optionVisibility';
import {
  ResourceReferenceField,
  validateResourceReference,
} from './ResourceReferenceField';
import { SecretOptionField } from './SecretOptionField';
import { validateSecretValue } from './secretOptions';
import { StorageFolderManagerField } from './StorageFolderManagerField';
import { DeployFormData } from './types';

// The server checks the same bounds and formulas; checking here says why
// before the customer submits.
const getFormulaValidator = (option, name) => (value, allValues?) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  // The server takes whole numbers; a decimal must not be truncated silently.
  if (!Number.isInteger(value)) {
    return translate('Enter a whole number.');
  }
  if (option.min != null && value < option.min) {
    return translate('Ensure this value is greater than or equal to {min}.', {
      min: option.min,
    });
  }
  if (option.max != null && value > option.max) {
    return translate('Ensure this value is less than or equal to {max}.', {
      max: option.max,
    });
  }
  const formulaError = getFormulaInputError(option, value);
  if (formulaError) {
    return formulaError;
  }
  // The limits it derives must fit their components, or the server refuses
  // them on rows the customer cannot edit.
  const offering = allValues?.offering;
  if (!offering) {
    return undefined;
  }
  // On an existing resource (the option dialog) the other inputs and the
  // limits kept when underivable come with the form, as the server uses them.
  return getDerivedLimitBoundsError(
    offering.options?.options,
    { ...allValues.derivedInputs, ...allValues.attributes, [name]: value },
    allValues.limits,
    getComponentsByType(offering.components),
    allValues.derivedFallback,
    allValues.derivedFloors,
  );
};

// The multiplier field keeps every keystroke and only pulls an out-of-range
// value back when the field is left, so the bounds are checked here as well:
// the form, not a blur handler, is what holds a submission back. Wording and
// shape follow getFormulaValidator, the other numeric option field.
const getMultiplierValidator = (option) => (value) => {
  const config = option.component_multiplier_config;
  if (!config || value === undefined || value === null || value === '') {
    return undefined;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
    return translate('Enter a whole number.');
  }
  if (config.min_limit != null && amount < config.min_limit) {
    return translate('Ensure this value is greater than or equal to {min}.', {
      min: config.min_limit,
    });
  }
  if (config.max_limit != null && amount > config.max_limit) {
    return translate('Ensure this value is less than or equal to {max}.', {
      max: config.max_limit,
    });
  }
  return undefined;
};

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

const VALIDATOR_MAPPING = {
  gt: greaterThanField,
  gte: greaterThanOrEqualField,
  lt: lessThanField,
  lte: lessThanOrEqualField,
};

/**
 * Builds a validator function for an option field, including cross-field validation.
 * @param option - The option field configuration
 * @param options - All options (to get labels for target fields)
 * @param allValues - All form values for cross-field validation
 * @param customValidator - Optional custom validator from params
 * @param hiddenKeys - Options hidden by their `visible_if` rules
 * @param key - Key of `option`, needed to tell whether it is hidden
 */
export const buildOptionValidator = (
  option: any,
  options: any,
  allValues: Record<string, any>,
  customValidator?: (value: any) => any,
  hiddenKeys?: ReadonlySet<string>,
  key?: string,
) => {
  // A hidden option has no value and is never required.
  if (key !== undefined && hiddenKeys?.has(key)) {
    return undefined;
  }

  const validators: Array<(value: any) => any> = [];

  // Add custom validator if provided (e.g., K8s config validator)
  if (customValidator) {
    validators.push(customValidator);
  }

  // Boolean fields skip `required`: an unchecked switch is undefined, which
  // `required` rejects, silently blocking submission.
  if (isRequiredOptionInput(option)) {
    validators.push(required);
  }

  const patternValidator = getOptionPatternValidator(option);
  if (patternValidator) {
    validators.push(patternValidator);
  }

  const transformValidator = getOptionTransformValidator(option);
  if (transformValidator) {
    validators.push(transformValidator);
  }

  // Add cross-field validators
  if (option.validators && Array.isArray(option.validators)) {
    option.validators.forEach((validator: AttributeValidator) => {
      if (hiddenKeys?.has(validator.target_field)) {
        return;
      }
      const targetOption = options.options?.[validator.target_field];
      const targetLabel = targetOption?.label;

      const validatorFn = VALIDATOR_MAPPING[validator.type];
      if (validatorFn) {
        validators.push(
          validatorFn(validator.target_field, allValues, targetLabel),
        );
      }
    });
  }

  if (validators.length === 0) {
    return undefined;
  }

  if (validators.length === 1) {
    return validators[0];
  }

  return composeValidators(...validators);
};

export const getComponentAndParams = (
  option,
  key,
  customer,
  loaders?: any,
  allModelsOption?: string,
  context: {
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
  } = {},
) => {
  let OptionField: FC<Partial<FormGroupProps>> = StringField;
  let params: Record<string, any> = {};
  if (key === allModelsOption) {
    return {
      OptionField: ModelSelectionField as FC<Partial<FormGroupProps>>,
      params: { options: option.choices } as Record<string, any>,
    };
  }
  switch (option.type) {
    case 'text':
      OptionField = TextField;
      break;

    case 'select_string':
      OptionField = SelectField;
      params = {
        options: option.choices.map((item) => ({
          label: item,
          value: item,
        })),
        noUpdateOnBlur: true,
        simpleValue: true,
      };
      break;

    case 'select_string_multi':
      OptionField = SelectMultiBooleanGroup;
      params = {
        options: option.choices,
      };
      break;

    case 'boolean':
      OptionField = SwitchField;
      params = {
        hideLabel: true,
        description: option.help_text,
        tooltip: '',
      };
      break;

    case 'integer':
      OptionField = NumberField;
      params = {
        parse: parseIntField,
        format: formatIntField,
      };
      break;
    case 'date':
      OptionField = DateField;
      break;
    case 'time':
      OptionField = TimeSelectField;
      break;
    // Existing resources of the provider's listed offerings, in the order's
    // project or organization.
    case 'resource_reference':
      OptionField = ResourceReferenceField as FC<Partial<FormGroupProps>>;
      params = {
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
      };
      break;
    case 'select_openstack_tenant':
      OptionField = AsyncSelectField;
      params = {
        key: key + '-' + customer?.uuid,
        loadOptions: loaders?.loadTenants,
        getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
        getOptionValue: (option) => option.backend_id,
        placeholder: translate('Select tenant...'),
      };
      break;
    case 'select_multiple_openstack_tenants':
      OptionField = AsyncSelectField;
      params = {
        key: key + '-' + customer?.uuid,
        loadOptions: loaders?.loadTenants,
        getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
        getOptionValue: (option) => option.backend_id,
        placeholder: translate('Select tenants...'),
        isMulti: true,
      };
      break;
    case 'select_openstack_instance':
      OptionField = AsyncSelectField;
      params = {
        key: key + '-' + customer?.uuid,
        loadOptions: loaders?.loadInstances,
        getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
        getOptionValue: (option) => option.backend_id,
        placeholder: translate('Select instance...'),
      };
      break;
    case 'select_multiple_openstack_instances':
      OptionField = AsyncSelectField;
      params = {
        key: key + '-' + customer?.uuid,
        loadOptions: loaders?.loadInstances,
        getOptionLabel: (option) => `${option.project_name} / ${option.name}`,
        getOptionValue: (option) => option.backend_id,
        placeholder: translate('Select instance...'),
        isMulti: true,
      };
      break;

    case 'conditional_cascade':
      OptionField = ConditionalCascadeField;
      params = {
        field: option,
      };
      break;
    case 'component_multiplier':
      OptionField = ComponentMultiplierField;
      params = {
        field: option,
        validate: getMultiplierValidator(option),
      };
      break;
    case 'component_formula':
      OptionField = ComponentFormulaField;
      params = {
        ...componentFormulaParams,
        field: option,
        validate: getFormulaValidator(option, key),
      };
      break;
    case 'component_sum':
      OptionField = ComponentSumField;
      params = {
        field: option,
      };
      break;
    case 'storage_folder_manager':
      OptionField = StorageFolderManagerField;
      params = {
        field: option,
      };
      break;

    // The topology comes from default_configs.topology_mode.
    case 'k8s_cluster_config':
      OptionField = K8sClusterConfigurationForm;
      params = getK8sParams(
        option,
        key,
        context.offeringUuid,
        context.projectUuid,
        customer?.uuid,
      );
      break;
    // A resource option: the egress rules of an existing cluster.
    case 'k8s_egress_rules':
      OptionField = K8sEgressRulesOptionField;
      params = {
        hideLabel: true,
        // Shown in the section itself: its inputs never blur the field.
        hideError: true,
        field: option,
        validate: (value) => {
          const errors = validateEgressRules(value, option.default_configs);
          return errors.length ? errors : undefined;
        },
      };
      break;
    case 'cidr':
      OptionField = CidrOptionField;
      params = {
        // Shown by the field: a list's rows never blur it.
        hideError: true,
        field: option,
        validate: (value) =>
          validateCidrValue(value, option.default_configs, option.required),
      };
      break;
    case 'secret':
      OptionField = SecretOptionField;
      params = {
        field: option,
        validate: (value) => validateSecretValue(value, option.default_configs),
      };
      break;
    // The release the order asks for, under its reserved name.
    case 'release':
      OptionField = ReleaseOptionField as FC<Partial<FormGroupProps>>;
      params = {
        offeringUuid: context.offeringUuid,
        minimumStability: context.releaseMinimumStability,
        releaseLabel: option.label,
        isRequired: Boolean(option.required),
      };
      break;
    case 'ipsec_vpn_config':
      OptionField = IpsecVpnConfigField;
      params = {
        // It renders its own titled card and the errors next to each input.
        hideLabel: true,
        hideError: true,
        field: option,
        optionLabels: getOptionLabels(context.options, context.optionLabels),
        validate: getIpsecValidator(
          option,
          getOptionLabels(context.options, context.optionLabels),
        ),
      };
      break;
  }

  return { OptionField, params };
};

// Types whose own check is part of validateFn, with Required and the
// cross-field rules; passed on their own it would replace them.
const COMPOSED_VALIDATOR_TYPES = [
  'component_formula',
  'component_multiplier',
  'cidr',
  'ipsec_vpn_config',
  'secret',
];

// One array for every render: react-final-form registers the field again
// whenever its initialValue changes identity.
const ORDERED_MODELS_INITIAL = [ALL_MODELS];

const validateOrderedModels = (value: unknown) =>
  Array.isArray(value) && !value.length
    ? translate('Choose at least one model, or All models.')
    : undefined;

/**
 * Inner component for react-final-form that uses useFormState for cross-field validation.
 * This is a separate component to ensure useFormState only subscribes when finalForm=true.
 */
export const OptionsForm = ({
  options,
  customer: preferedCustomer,
  allModelsOption,
  orderForm,
  secretInputs,
  referenceInputs = true,
  providerSide,
  optionLabels,
  offeringUuid,
  projectUuid,
  group,
  releaseMinimumStability,
}: {
  options: OfferingOptions;
  customer?: DeployFormData['customer'];
  // The option that holds the resource's model selection, which also offers
  // All models (getAllModelsOption). An order sends ["*"] for it as well.
  allModelsOption?: string;
  // An order: the model selection starts on All models, and an empty one is
  // refused, so unticking everything cannot order a resource without models.
  // Not for edits of several resources at once, where an untouched field
  // must stay unset.
  orderForm?: boolean;
  // Secret options are asked for: only where an order is placed. Elsewhere
  // (a proposal's resource request, editing several resources) a secret
  // would be stored with the other values or given to every resource, so
  // its field is left out.
  secretInputs?: boolean;
  // References to existing resources are asked for: not where no single
  // project is known (editing several resources, a call's request).
  referenceInputs?: boolean;
  // A provider's form, such as an order's approval.
  providerSide?: boolean;
  // Labels of options outside `options` that an option may name, such as
  // the cidr options an IPsec option keeps clear of.
  optionLabels?: Record<string, string>;
  // The offering whose options these are; the order form also holds it as
  // the `offering` value.
  offeringUuid?: string;
  // The project of the order or resource, where the form holds none (a
  // resource's options, a provider's approval): a cluster's VPCs are its.
  projectUuid?: string;
  // Only the inputs of this group, on the order form's step for it. Which
  // inputs are hidden is still worked out over all of them, as a rule may
  // refer to an input of another group.
  group?: OptionGroupEnum;
  // The least stable release the offering lets an order name, for its
  // release option.
  releaseMinimumStability?: ReleaseStabilityEnum | null;
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const form = useForm();
  const selectedCustomer = useCustomer();
  const customer = preferedCustomer || selectedCustomer;

  const loadTenants = useMemo(
    () => fetchOpenstackOptions(TENANT_TYPE, customer?.uuid),
    [customer?.uuid],
  );

  const loadInstances = useMemo(
    () => fetchOpenstackOptions(INSTANCE_TYPE, customer?.uuid),
    [customer?.uuid],
  );

  const hiddenKeys = useMemo(
    () => getHiddenOptionKeys(options.options, values?.attributes),
    [options.options, values?.attributes],
  );

  // Hidden options must not keep a value: clear it as soon as the option is
  // hidden, so that ticking a box back on starts from an empty follow-up.
  // The key is a string so that the effect only re-runs when the set changes.
  const inGroup = useCallback(
    (key: string) => !group || getOptionGroup(options.options?.[key]) === group,
    [options.options, group],
  );
  // Cleared: every input of the group, also one missing from the order.
  const ownKeys = useMemo(
    () => Object.keys(options.options || {}).filter(inGroup),
    [options.options, inGroup],
  );
  // Shown: the group's inputs in the provider's order.
  const shownKeys = useMemo(
    () => (options.order || []).filter(inGroup),
    [options.order, inGroup],
  );
  // Each group's step clears its own inputs only.
  const hiddenWithValues = [...hiddenKeys]
    .filter((key) => ownKeys.includes(key))
    .filter((key) => values?.attributes?.[key] !== undefined)
    .sort()
    .join('\n');
  useEffect(() => {
    if (!hiddenWithValues) {
      return;
    }
    form.batch(() => {
      hiddenWithValues.split('\n').forEach((key) => {
        form.change(`attributes.${key}`, undefined);
      });
    });
  }, [form, hiddenWithValues]);

  return (
    <>
      {options.order &&
        shownKeys.map((key) => {
          const option = options.options[key];
          if (!option || hiddenKeys.has(key)) {
            return null;
          }
          if (option.type === 'resource_reference' && !referenceInputs) {
            return null;
          }
          if (option.type === 'secret' && !secretInputs) {
            return null;
          }
          // A release is named when ordering, on the order form alone.
          if (option.type === 'release' && !orderForm) {
            return null;
          }
          const { OptionField, params } = getComponentAndParams(
            option,
            key,
            customer,
            { loadTenants, loadInstances },
            allModelsOption,
            {
              options,
              optionLabels,
              offeringUuid: offeringUuid ?? values?.offering?.uuid,
              projectUuid: projectUuid ?? values?.project?.uuid,
              providerSide,
              releaseMinimumStability:
                releaseMinimumStability ??
                values?.offering?.plugin_options?.release_minimum_stability,
            },
          );

          const orderedModels = orderForm && key === allModelsOption;

          // Build validator with cross-field support
          const validateFn = buildOptionValidator(
            option,
            options,
            values,
            orderedModels ? validateOrderedModels : params.validate,
            hiddenKeys,
            key,
          );

          // Fields that render their own heading opt out of the whole
          // `FormGroup` label row: passing only `label={false}` would still
          // leave the required marker and the help tooltip behind.
          const hideLabel = Boolean(params.hideLabel);

          return (
            <FormGroup
              key={key}
              label={hideLabel ? undefined : option.label}
              help={hideLabel ? undefined : option.help_text}
              helpEnd
              required={
                hideLabel || isProvidedSecret(option)
                  ? undefined
                  : option.required
              }
            >
              {(() => {
                const { key: remountKey, ...fieldParams } = params;
                // The range and formula checks are part of validateFn, with
                // Required and the cross-field rules; passed on their own they
                // would replace them.
                if (COMPOSED_VALIDATOR_TYPES.includes(option.type)) {
                  delete fieldParams.validate;
                }
                return (
                  <Field
                    key={remountKey}
                    name={`attributes.${key}`}
                    component={OptionField}
                    validate={validateFn}
                    {...fieldParams}
                    {...(orderedModels
                      ? { initialValue: ORDERED_MODELS_INITIAL }
                      : {})}
                    {...(OptionField === SwitchField
                      ? { label: option.label, description: option.help_text }
                      : {})}
                  />
                );
              })()}
              {!params.hideError && (
                <FormFieldError name={`attributes.${key}`} />
              )}
              <OptionTransformPreview
                option={option}
                name={`attributes.${key}`}
              />
            </FormGroup>
          );
        })}
    </>
  );
};
