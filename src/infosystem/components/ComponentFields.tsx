import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { useForm, useFormState } from 'react-final-form';
import {
  Component,
  infosystemComponentsList,
  InfosystemEnvironment,
  infosystemEnvironmentsList,
} from 'waldur-js-client';

import { FormText } from 'waldur-ui';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
} from '@/form';
import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import {
  projectAutocomplete,
  publicOfferingsAutocomplete,
} from '@/marketplace/common/autocompletes';

import { useOfferingPlans, usePlanInfo, useProjectName } from '../hooks';
import {
  ComponentFormValues,
  getWindowOptions,
  toComponentFormValues,
} from '../utils';

/**
 * The fields of a component, shared by the wizard that adds one and the
 * tabs that edit one: what decides its resources, by kind.
 */

const PlanField: FC<{ label: string; isRequired?: boolean }> = ({
  label,
  isRequired,
}) => {
  const { values } = useFormState<ComponentFormValues>();
  const { data, isLoading } = useOfferingPlans(values.offering?.uuid);
  const options = useMemo(
    () =>
      (data?.plans || [])
        .filter((plan) => !plan.archived)
        .map((plan) => ({ value: plan.uuid, label: plan.name })),
    [data],
  );
  return (
    <SelectGroup
      name="plan"
      label={label}
      options={options}
      simpleValue
      isLoading={isLoading}
      isClearable={!isRequired}
      isDisabled={!values.offering}
      placeholder={
        values.offering
          ? translate('Select plan...')
          : translate('Select an offering first')
      }
      required={isRequired}
      validate={isRequired ? required : undefined}
    />
  );
};

const OfferingField: FC<{ customerUuid: string; isRequired?: boolean }> = ({
  customerUuid,
  isRequired,
}) => {
  const form = useForm<ComponentFormValues>();
  const loadOfferings = useMemo(
    () => publicOfferingsAutocomplete({ allowed_customer_uuid: customerUuid }),
    [customerUuid],
  );
  return (
    <AsyncSelectGroup
      name="offering"
      label={translate('Offering')}
      loadOptions={loadOfferings}
      defaultOptions
      getOptionValue={(option) => option.uuid}
      getOptionLabel={(option) => option.name || option.uuid}
      noOptionsMessage={() => translate('No offerings found')}
      isClearable={!isRequired}
      required={isRequired}
      validate={isRequired ? required : undefined}
      onChange={() => form.change('plan', null)}
    />
  );
};

const BoundFields: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const { values } = useFormState<ComponentFormValues>();
  const loadProjects = useMemo(
    () => projectAutocomplete(infosystem.customer),
    [infosystem.customer],
  );
  return (
    <>
      <SelectGroup
        name="selector_type"
        label={translate('How resources are found')}
        options={[
          {
            value: 'resource',
            label: translate('By selector: resources matching the filters'),
          },
          { value: 'manual', label: translate('By hand: bind each resource') },
        ]}
        simpleValue
        isClearable={false}
      />
      {values.selector_type !== 'manual' && (
        <>
          <OfferingField customerUuid={infosystem.customer} />
          <PlanField label={translate('Plan')} />
          {!infosystem.project && (
            <AsyncSelectGroup
              name="project"
              label={translate('Project')}
              placeholder={translate('Any project of the organization')}
              loadOptions={loadProjects}
              defaultOptions
              getOptionValue={(option) => option.uuid}
              getOptionLabel={(option) => option.name || option.uuid}
              noOptionsMessage={() => translate('No projects found')}
              isClearable
            />
          )}
          <StringGroup
            name="name_glob"
            label={translate('Resource name pattern')}
            placeholder={translate('e.g. db-*')}
            description={translate(
              'Shell-style pattern: * matches any text, ? one character.',
            )}
          />
          <StringGroup
            name="offering_type"
            label={translate('Offering type')}
            placeholder={translate('e.g. OpenStack.Instance')}
          />
        </>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        <NumberGroup
          name="expected_min"
          label={translate('Expected minimum')}
          min={0}
        />
        <NumberGroup
          name="expected_max"
          label={translate('Expected maximum')}
          min={0}
        />
      </div>
    </>
  );
};

const PlannedFields: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => (
  <>
    <OfferingField customerUuid={infosystem.customer} isRequired />
    <PlanField label={translate('Intended plan')} isRequired />
  </>
);

const ExternalFields: FC = () => (
  <>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
      <NumberGroup
        name="availability"
        label={translate('Declared availability (%)')}
        min={0}
        max={100}
        step={0.001}
        placeholder={translate('e.g. 99.5')}
      />
      <SelectGroup
        name="window"
        label={translate('Measured over')}
        options={getWindowOptions()}
        simpleValue
        isClearable
      />
    </div>
    <StringGroup
      name="jurisdiction"
      label={translate('Jurisdiction')}
      placeholder={translate('e.g. EE')}
    />
  </>
);

/**
 * The other infosystems of the organization, for a component shared from
 * one of them.
 */
const otherInfosystemsAutocomplete = (customerUuid: string, own: string) => {
  const load = createLoadOptions(infosystemEnvironmentsList, 'name', {
    customer_uuid: customerUuid,
    o: ['name'],
  });
  return async (...args: Parameters<typeof load>) => {
    const result = await load(...args);
    return {
      ...result,
      options: result.options.filter((option) => option.uuid !== own),
    };
  };
};

/** Components a reference may use: any of the infosystem but its references. */
const useReferenceableComponents = (infosystemUuid: string | undefined) =>
  useQuery({
    queryKey: ['InfosystemReferenceableComponents', infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemComponentsList({
          query: {
            environment_uuid: infosystemUuid,
            kind: ['bound', 'planned', 'external'],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    enabled: Boolean(infosystemUuid),
  });

/**
 * A component shared from another infosystem of the organization: pick that
 * infosystem, then its component. The name and role follow the component
 * until they are changed.
 */
const ReferenceFields: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const form = useForm<ComponentFormValues>();
  const { values } = useFormState<ComponentFormValues>();
  const loadInfosystems = useMemo(
    () => otherInfosystemsAutocomplete(infosystem.customer, infosystem.uuid),
    [infosystem.customer, infosystem.uuid],
  );
  const owner = values.owner_infosystem?.uuid;
  const { data, isLoading } = useReferenceableComponents(owner);
  const options = useMemo(
    () =>
      (data || []).map((component) => ({
        value: component.uuid,
        label: component.name,
        role: component.role,
      })),
    [data],
  );
  return (
    <>
      <FormText className="mb-4">
        {translate(
          'It uses a component of another infosystem of the organization, which stays its owner and pays for it: it counts the resources and sites of that component, costs nothing here, and binds no resources of its own.',
        )}
      </FormText>
      <AsyncSelectGroup
        name="owner_infosystem"
        label={translate('Infosystem')}
        loadOptions={loadInfosystems}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        noOptionsMessage={() =>
          translate('No other infosystem in this organization')
        }
        required
        validate={required}
        onChange={() => form.change('referenced', null)}
      />
      <SelectGroup
        name="referenced"
        label={translate('Component')}
        options={options}
        simpleValue
        isLoading={isLoading}
        isClearable={false}
        isDisabled={!owner}
        placeholder={
          owner
            ? translate('Select component...')
            : translate('Select an infosystem first')
        }
        noOptionsMessage={() =>
          translate('The infosystem has no component to share')
        }
        required
        validate={required}
        onChange={(chosen: (typeof options)[number] | null) => {
          if (!chosen) return;
          if (!values.name?.trim()) form.change('name', chosen.label);
          form.change('role', chosen.role);
        }}
      />
    </>
  );
};

export const validateRange = (values: ComponentFormValues) => {
  const min = values.expected_min;
  const max = values.expected_max;
  if (
    min !== null &&
    min !== undefined &&
    min !== '' &&
    max !== null &&
    max !== undefined &&
    max !== '' &&
    Number(min) > Number(max)
  ) {
    return {
      expected_max: translate('Must not be lower than the expected minimum.'),
    };
  }
  return {};
};

/** What a kind of component means, under its select. */
export const getKindDescription = (kind: ComponentFormValues['kind']) =>
  kind === 'planned'
    ? translate('Not deployed yet: priced on its plan.')
    : kind === 'external'
      ? translate('Run outside this portal: described by what it promises.')
      : kind === 'reference'
        ? translate('Owned by another infosystem of the organization.')
        : translate('Backed by resources of this portal.');

/** The fields that decide the component's resources, for its kind. */
export const KindFields: FC<{
  infosystem: InfosystemEnvironment;
  isEdit?: boolean;
}> = ({ infosystem, isEdit }) => {
  const { values } = useFormState<ComponentFormValues>();
  return (
    <>
      {values.kind === 'bound' && <BoundFields infosystem={infosystem} />}
      {values.kind === 'planned' && <PlannedFields infosystem={infosystem} />}
      {values.kind === 'external' && <ExternalFields />}
      {values.kind === 'reference' && !isEdit && (
        <ReferenceFields infosystem={infosystem} />
      )}
    </>
  );
};

/**
 * The form values of an existing component, once the names of its
 * offering and project are known; `resolving` until then.
 */
export const useComponentFormValues = (component: Component) => {
  const selector = (component.selector || {}) as Record<string, string>;
  const planInfo = usePlanInfo(
    component.kind === 'planned' ? component.intended_plan : null,
  );
  const offeringUuid =
    component.kind === 'planned'
      ? planInfo.data?.offering_uuid
      : selector.offering_uuid;
  const offering = useOfferingPlans(offeringUuid);
  const project = useProjectName(selector.project_uuid);
  const resolving =
    planInfo.isLoading ||
    (Boolean(offeringUuid) && offering.isLoading) ||
    (Boolean(selector.project_uuid) && project.isLoading);
  const initialValues = useMemo<ComponentFormValues>(
    () =>
      toComponentFormValues(component, {
        offering: offeringUuid
          ? { uuid: offeringUuid, name: offering.data?.name }
          : null,
        project: selector.project_uuid
          ? { uuid: selector.project_uuid, name: project.data }
          : null,
      }),
    // Built once the lookups are done; later changes must not reset the form.
    [component, resolving],
  );
  return { initialValues, resolving };
};
