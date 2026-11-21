import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import {
  Component,
  infosystemComponentsCreate,
  infosystemComponentsPartialUpdate,
  Infosystem,
} from 'waldur-js-client';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import {
  projectAutocomplete,
  publicOfferingsAutocomplete,
} from '@/marketplace/common/autocompletes';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { useOfferingPlans, usePlanInfo, useProjectName } from '../hooks';
import {
  ComponentFormValues,
  getKindOptions,
  getRoleOptions,
  getWindowOptions,
  toComponentFormValues,
  toComponentPayload,
} from '../utils';

interface OwnProps {
  resolve: {
    infosystem: Infosystem;
    component?: Component;
    refetch?(): void;
  };
}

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

const BoundFields: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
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

const PlannedFields: FC<{ infosystem: Infosystem }> = ({ infosystem }) => (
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

const validateRange = (values: ComponentFormValues) => {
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

export const ComponentFormDialog: FC<OwnProps> = ({
  resolve: { infosystem, component, refetch },
}) => {
  const isEdit = Boolean(component?.uuid);
  const selector = (component?.selector || {}) as Record<string, string>;
  const planInfo = usePlanInfo(
    component?.kind === 'planned' ? component.intended_plan : null,
  );
  const offeringUuid =
    component?.kind === 'planned'
      ? planInfo.data?.offering_uuid
      : selector.offering_uuid;
  const offering = useOfferingPlans(offeringUuid);
  const project = useProjectName(selector.project_uuid);
  const resolving =
    isEdit &&
    (planInfo.isLoading ||
      (Boolean(offeringUuid) && offering.isLoading) ||
      (Boolean(selector.project_uuid) && project.isLoading));

  const initialValues = useMemo<ComponentFormValues>(
    () =>
      component
        ? toComponentFormValues(component, {
            offering: offeringUuid
              ? { uuid: offeringUuid, name: offering.data?.name }
              : null,
            project: selector.project_uuid
              ? { uuid: selector.project_uuid, name: project.data }
              : null,
          })
        : {
            name: '',
            role: 'application',
            kind: 'bound',
            selector_type: 'resource',
          },
    // Built once the lookups are done; later changes must not reset the form.

    [component, resolving],
  );

  const mutation = useManagedMutation<unknown, unknown, ComponentFormValues>({
    mutationFn: (values) => {
      const body = toComponentPayload(values);
      return isEdit
        ? infosystemComponentsPartialUpdate({
            path: { uuid: component.uuid },
            body,
          })
        : infosystemComponentsCreate({
            body: { ...body, name: values.name, infosystem: infosystem.uuid },
          });
    },
    successMessage: isEdit
      ? translate('Component has been updated and its bindings re-evaluated.')
      : translate('Component has been added and its bindings evaluated.'),
    errorMessage: isEdit
      ? translate('Unable to update component.')
      : translate('Unable to add component.'),
    refetch,
  });

  return (
    <Form<ComponentFormValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      validate={validateRange}
      render={({ handleSubmit, submitting, invalid, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit ? translate('Edit component') : translate('Add component')
            }
            iconNode={
              isEdit ? (
                <PencilSimpleIcon weight="bold" />
              ) : (
                <PlusCircleIcon weight="bold" />
              )
            }
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid || resolving}
                  label={isEdit ? translate('Save') : translate('Add')}
                  variant="primary"
                />
              </>
            }
          >
            {resolving ? (
              <LoadingSpinner />
            ) : (
              <>
                <StringGroup
                  name="name"
                  label={translate('Name')}
                  required
                  validate={required}
                  autoFocus
                />
                <TextGroup
                  name="description"
                  label={translate('Description')}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
                  <SelectGroup
                    name="role"
                    label={translate('Role')}
                    options={getRoleOptions()}
                    simpleValue
                    isClearable={false}
                  />
                  <SelectGroup
                    name="kind"
                    label={translate('Kind')}
                    options={getKindOptions()}
                    simpleValue
                    isClearable={false}
                    description={
                      values.kind === 'planned'
                        ? translate('Not deployed yet: priced on its plan.')
                        : values.kind === 'external'
                          ? translate(
                              'Run outside this portal: described by what it promises.',
                            )
                          : translate('Backed by resources of this portal.')
                    }
                  />
                </div>
                {values.kind === 'bound' && (
                  <BoundFields infosystem={infosystem} />
                )}
                {values.kind === 'planned' && (
                  <PlannedFields infosystem={infosystem} />
                )}
                {values.kind === 'external' && <ExternalFields />}
              </>
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};
