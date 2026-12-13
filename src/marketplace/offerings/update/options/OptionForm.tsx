import { useEffect } from 'react';
import { useForm, useFormState } from 'react-final-form';

import { required } from '@/core/validators';
import { BooleanGroup, SelectGroup, StringGroup } from '@/form';
import { FieldError } from '@/form/FieldError';
import { translate } from '@/i18n';
import { isUniqueOptionFieldType } from '@/marketplace/common/optionErrors';
import {
  getOptionGroupLabel,
  OPTION_GROUPS,
} from '@/marketplace/common/optionGroups';
import { RELEASE_ATTRIBUTE } from '@/marketplace/releases/utils';

import { InternalNamePrefill } from '../../InternalNamePrefill';

import { ChoicesOptionConfig } from './ChoicesOptionConfig';
import { ComponentMultiplierConfiguration } from './ComponentMultiplierConfiguration';
import { ConditionalCascadeConfiguration } from './ConditionalCascadeConfiguration';
import { getFormulaOrderOptions } from './constants';
import {
  ComponentFormulaConfiguration,
  ComponentSumConfiguration,
} from './DerivedLimitConfiguration';
import { DisplayLimitConfiguration } from './DisplayLimitConfiguration';
import { DisplayNameField } from './DisplayNameField';
import { InternalNameField } from './InternalNameField';
import { K8sDefaultsConfiguration } from './K8sDefaultsConfiguration';
import {
  CidrPolicyConfiguration,
  IpsecPolicyConfiguration,
} from './NetworkOptionConfiguration';
import { NumericOptionConfig } from './NumericOptionConfig';
import { OptionTypeGroup } from './OptionTypeGroup';
import { PatternConfiguration } from './PatternConfiguration';
import { ResourceReferenceConfiguration } from './ResourceReferenceConfiguration';
import { SecretOptionConfiguration } from './SecretOptionConfiguration';
import { StorageFolderConfiguration } from './StorageFolderConfiguration';
import { StringOptionConfig } from './StringOptionConfig';
import { TransformConfiguration } from './TransformConfiguration';
import { VisibleIfConfiguration } from './VisibleIfConfiguration';

// A formula resource option takes its formulas from the order option it pairs
// with, so it has no settings of its own.
export const hasOptionSettings = (
  type?: string,
  resourceType?: 'options' | 'resource_options',
) =>
  Boolean(type && type in OPTION_COMPONENTS) &&
  !(resourceType === 'resource_options' && type === 'component_formula');

// The pattern checks what the user types and the transform rewrites it, so
// they sit together; the default value belongs with the pattern it must match.
const TextSettings = () => (
  <>
    <PatternConfiguration />
    <TransformConfiguration />
  </>
);

const StringSettings = () => (
  <>
    <StringOptionConfig />
    <TextSettings />
  </>
);

const OPTION_COMPONENTS = {
  integer: NumericOptionConfig,
  money: NumericOptionConfig,
  select_string: ChoicesOptionConfig,
  select_string_multi: ChoicesOptionConfig,
  string: StringSettings,
  text: TextSettings,
  conditional_cascade: ConditionalCascadeConfiguration,
  component_multiplier: ComponentMultiplierConfiguration,
  component_formula: ComponentFormulaConfiguration,
  component_sum: ComponentSumConfiguration,
  storage_folder_manager: StorageFolderConfiguration,
  k8s_cluster_config: K8sDefaultsConfiguration,
  cidr: CidrPolicyConfiguration,
  ipsec_vpn_config: IpsecPolicyConfiguration,
  secret: SecretOptionConfiguration,
  resource_reference: ResourceReferenceConfiguration,
};

/**
 * The internal name. A formula resource option shares it with the order
 * option whose value it changes, so it is picked from those instead.
 */
const NameFields = ({
  resourceType,
  offering,
  optionKey,
}: {
  resourceType: 'options' | 'resource_options';
  offering;
  optionKey?: string;
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const form = useForm();
  const pairing =
    resourceType === 'resource_options' &&
    values.type?.value === 'component_formula';
  // A release option holds the release under the one name the backend
  // reserves for it, which no other option may take.
  const isRelease = values.type?.value === 'release';
  useEffect(() => {
    if (isRelease && values.name !== RELEASE_ATTRIBUTE) {
      form.change('name', RELEASE_ATTRIBUTE);
    } else if (!isRelease && !optionKey && values.name === RELEASE_ATTRIBUTE) {
      form.change('name', undefined);
    }
  }, [form, isRelease, optionKey, values.name]);
  // One resource option per order option: those already paired are left
  // out, except the one being edited.
  const candidates = getFormulaOrderOptions(offering).filter(
    (candidate) =>
      candidate.value === optionKey ||
      !offering?.resource_options?.options?.[candidate.value],
  );
  const stale =
    pairing &&
    values.name &&
    !candidates.some((candidate) => candidate.value === values.name);
  // A name typed or prefilled before the type changed would be kept, unseen,
  // and pair with nothing.
  useEffect(() => {
    if (stale) {
      form.change('name', undefined);
    }
  }, [form, stale]);
  if (isRelease) {
    return null;
  }
  if (pairing) {
    return (
      <SelectGroup
        name="name"
        label={translate('Order option')}
        description={
          optionKey
            ? translate(
                'Resources keep their values under this name, so it cannot be changed. To pair with another order option, delete this option and add a new one.',
              )
            : translate(
                'The Component Formula order option whose value customers can change after ordering.',
              )
        }
        required
        validate={required}
        options={candidates}
        isClearable={false}
        isDisabled={Boolean(optionKey)}
        simpleValue
      />
    );
  }
  return (
    <>
      <InternalNameField />
      <InternalNamePrefill source="label" target="name" />
    </>
  );
};

// A release option is always shown: hidden, it would be left out of the
// order, which a required one then refuses for a field the customer cannot
// see. A rule set before the type changed is dropped with it.
const VisibilityRule = ({ options, optionKey }) => {
  const { values } = useFormState({ subscription: { values: true } });
  const form = useForm();
  const isRelease = values.type?.value === 'release';
  const hasRule = Boolean(values.visible_if);
  useEffect(() => {
    if (isRelease && hasRule) {
      form.change('visible_if', undefined);
    }
  }, [form, isRelease, hasRule]);
  return isRelease ? null : (
    <VisibleIfConfiguration options={options} optionKey={optionKey} />
  );
};

// A sum has nothing for the customer to fill in, so it cannot be required.
const RequiredGroup = () => {
  const { values } = useFormState({ subscription: { values: true } });
  return values.type?.value === 'component_sum' ? null : (
    <BooleanGroup name="required" label={translate('Required')} />
  );
};

// Not a registered field, and it is raised by the type on the first step while
// the choices that can break it live on the second, so both steps show it.
const DependentsError = () => {
  const { errors } = useFormState({ subscription: { errors: true } });
  return errors?.dependents ? <FieldError error={errors.dependents} /> : null;
};

// Like Required, it applies to several types, so it sits on the first step
// rather than on each type's settings step.
const UniqueField = () => {
  const { values } = useFormState({ subscription: { values: true } });
  return isUniqueOptionFieldType(values.type?.value) ? (
    <BooleanGroup
      name="unique"
      label={translate('Unique across resources')}
      description={translate(
        'Reject a value that another non-terminated resource of this offering already uses.',
      )}
    />
  ) : null;
};

/**
 * First step: the option itself. Everything the dialog used to show up front
 * stays here — including the visibility rule and the Required switch, which
 * apply to every type and must not be a step away.
 */
export const OptionBasicsForm = ({
  resourceType,
  offering,
  optionKey,
}: {
  resourceType: 'options' | 'resource_options';
  offering;
  optionKey?: string;
}) => (
  <>
    <DisplayNameField />
    <NameFields
      resourceType={resourceType}
      offering={offering}
      optionKey={optionKey}
    />
    <StringGroup label={translate('Description')} name="help_text" />
    <OptionTypeGroup
      resourceType={resourceType}
      offering={offering}
      optionKey={optionKey}
    />
    {resourceType === 'options' ? (
      <SelectGroup
        name="group"
        label={translate('Group')}
        description={translate(
          'The step of the order form the input is shown in. Without a group it is in Main.',
        )}
        options={OPTION_GROUPS.map((group) => ({
          value: group,
          label: getOptionGroupLabel(group),
        }))}
        simpleValue
        isClearable
        placeholder={getOptionGroupLabel('main')}
      />
    ) : null}
    <VisibilityRule options={offering?.[resourceType]} optionKey={optionKey} />
    {resourceType === 'options' ? <RequiredGroup /> : null}
    <UniqueField />
    <DependentsError />
  </>
);

/**
 * Second step: the settings of the chosen type. The wizard only adds this step
 * for types that have settings (see `hasOptionSettings`).
 */
export const OptionSettingsForm = ({
  offering,
  resourceType,
}: {
  offering;
  resourceType?: 'options' | 'resource_options';
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const OptionComponent = OPTION_COMPONENTS[values.type?.value];

  if (!OptionComponent) {
    return null;
  }

  return (
    <>
      <OptionComponent offering={offering} resourceType={resourceType} />
      {/* Read from the resource, so an order option cannot hold one. */}
      {resourceType === 'resource_options' &&
      values.type?.value === 'integer' ? (
        <DisplayLimitConfiguration offering={offering} />
      ) : null}
      <DependentsError />
    </>
  );
};
