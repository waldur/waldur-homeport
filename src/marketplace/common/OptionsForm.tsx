import { useMemo } from 'react';
import { useFormState } from 'react-final-form';
import {
  OfferingOptions,
  OptionGroupEnum,
  ReleaseStabilityEnum,
} from 'waldur-js-client';

import {
  getOptionField,
  OptionsForm as SharedOptionsForm,
} from 'waldur-marketplace';

import { StringField } from '@/form';
import { INSTANCE_TYPE, TENANT_TYPE } from '@/openstack/constants';
import { useCustomer } from '@/workspace/hooks';

import { fetchOpenstackOptions } from './fetchOpenstackOptions';
import {
  getProviderOptionFields,
  ProviderOptionContext,
} from './providerOptionFields';
import { DeployFormData } from './types';

export { buildOptionValidator } from 'waldur-marketplace';

/** One option's field outside the form, as in a provider's approval. */
export const getComponentAndParams = (
  option,
  key: string,
  customer,
  loaders?: any,
  allModelsOption?: string,
  context?: ProviderOptionContext,
) =>
  getOptionField(
    option,
    key,
    getProviderOptionFields(customer, loaders, context),
    allModelsOption,
  ) ?? { OptionField: StringField, params: {} as Record<string, any> };

/** The shared options form, with the portal's fields and lookups. */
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

  const omittedTypes = [
    ...(referenceInputs ? [] : ['resource_reference']),
    ...(secretInputs ? [] : ['secret']),
    // A release is named when ordering, on the order form alone.
    ...(orderForm ? [] : ['release']),
  ];

  return (
    <SharedOptionsForm
      options={options}
      allModelsOption={allModelsOption}
      orderForm={orderForm}
      group={group}
      omittedTypes={omittedTypes}
      fields={getProviderOptionFields(
        customer,
        { loadTenants, loadInstances },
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
      )}
    />
  );
};
