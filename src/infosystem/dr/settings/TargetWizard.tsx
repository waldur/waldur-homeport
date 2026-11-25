import { CaretLeftIcon, CrosshairIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { useForm } from 'react-final-form';
import {
  DrProfile,
  DrProfileRequest,
  infosystemDrProfilesCreate,
  infosystemDrProfilesPartialUpdate,
  marketplacePublicOfferingsRetrieve,
  projectsRetrieve,
} from 'waldur-js-client';

import { BaseButton, PropertyItem, PropertyList } from 'waldur-ui';
import {
  Wizard,
  WizardFooterRenderProps,
  WizardStepProps,
} from 'waldur-wizard';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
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
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';

import { DR_QUERY_KEY } from '../labels';

import { RefusalJump, StepModal, toSubmitErrors } from './wizardErrors';

interface Option {
  uuid: string;
  name: string;
}

interface TargetValues {
  name: string;
  target_offering: Option | null;
  target_project: Option | null;
  capability_name: string;
  /** The landing zones and network mappings, as JSON text. */
  platform: string;
  networks: string;
}

const FIELD_STEPS: Record<string, number> = {
  name: 0,
  target_offering: 0,
  target_project: 0,
  capability_name: 1,
  capability: 1,
  platform: 1,
  networks: 1,
};

/** The DRIM spec's example of a landing zone. */
const PLATFORM_EXAMPLE = {
  vm: { provider: 'openstack', region: 'RegionOne' },
};

/** The DRIM spec's example of a network mapping. */
const NETWORKS_EXAMPLE = { backend: { subnet: '10.42.0.0/24' } };

const toJsonText = (value: unknown) =>
  value && Object.keys(value as object).length
    ? JSON.stringify(value, null, 2)
    : '';

/** A JSON object, or a refusal that says what is wrong with the text. */
const validateJsonObject = (value: string) => {
  if (!value?.trim()) return undefined;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? undefined
      : translate('An object such as the example is expected.');
  } catch {
    return translate('Not valid JSON.');
  }
};

const parseJsonObject = (value: string) =>
  value?.trim() ? JSON.parse(value) : {};

/** The top-level names of a JSON object's text; none when it does not parse. */
const namesOf = (value: string) => {
  try {
    return Object.keys(parseJsonObject(value));
  } catch {
    return [];
  }
};

const toTargetRequest = (
  values: TargetValues,
  customer: string,
  editing: boolean,
): Partial<DrProfileRequest> => {
  const body: Partial<DrProfileRequest> = {
    name: values.name,
    target_offering: values.target_offering?.uuid || null,
    target_project: values.target_project?.uuid || null,
    platform: parseJsonObject(values.platform),
    networks: parseJsonObject(values.networks),
  };
  if (values.capability_name) {
    body.capability_name =
      values.capability_name as DrProfileRequest['capability_name'];
  }
  if (!editing) body.customer = customer;
  return body;
};

/** The names of the offering and project a target already has, to show them. */
const useCurrentNames = (profile?: DrProfile) =>
  useQuery({
    queryKey: [
      DR_QUERY_KEY,
      'profile-names',
      profile?.target_offering,
      profile?.target_project,
    ],
    queryFn: async () => {
      const [offering, project] = await Promise.all([
        profile?.target_offering
          ? marketplacePublicOfferingsRetrieve({
              path: { uuid: profile.target_offering },
            })
              .then((response) => response.data.name)
              .catch(() => null)
          : null,
        profile?.target_project
          ? projectsRetrieve({ path: { uuid: profile.target_project } })
              .then((response) => response.data.name)
              .catch(() => null)
          : null,
      ]);
      return { offering, project };
    },
    enabled: Boolean(profile?.target_offering || profile?.target_project),
  });

interface TargetData {
  customer: string;
}

const PlaceStep: FC<WizardStepProps> = (props) => {
  const { customer } = props.data as TargetData;
  const loadOfferings = useMemo(
    () => publicOfferingsAutocomplete({ allowed_customer_uuid: customer }),
    [customer],
  );
  const loadProjects = useMemo(() => projectAutocomplete(customer), [customer]);
  return (
    <StepModal {...props}>
      <p className="mb-4 text-sm text-tertiary">
        {translate(
          'A recovery and a validation rebuild the system here: a restore target names the cloud and the project its resources are created in.',
        )}
      </p>
      <StringGroup
        name="name"
        label={translate('Name')}
        required
        validate={required}
      />
      <AsyncSelectGroup
        name="target_offering"
        label={translate('Target offering')}
        loadOptions={loadOfferings}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        noOptionsMessage={() => translate('No offerings found')}
        isClearable
        description={translate('The cloud the restored resources run on.')}
      />
      <AsyncSelectGroup
        name="target_project"
        label={translate('Target project')}
        loadOptions={loadProjects}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        noOptionsMessage={() => translate('No projects found')}
        isClearable
        description={translate(
          'A project of the organization: the restored resources are created and billed there.',
        )}
      />
    </StepModal>
  );
};

const ExampleButton: FC<{ name: keyof TargetValues; example: object }> = ({
  name,
  example,
}) => {
  const form = useForm<TargetValues>();
  return (
    <BaseButton
      variant="text-primary"
      size="sm"
      label={translate('Insert the example')}
      onClick={() => form.change(name, JSON.stringify(example, null, 2))}
    />
  );
};

const PlatformStep: FC<WizardStepProps> = (props) => (
  <StepModal {...props}>
    <SelectGroup
      name="capability_name"
      label={translate('Capability descriptor')}
      options={[{ value: 'rhosp17', label: 'rhosp17' }]}
      simpleValue
      isClearable
      placeholder={translate('Keep as it is')}
      description={translate(
        'What the target can reproduce, as a descriptor shipped with the portal: the target fit of a plan is read from it.',
      )}
    />
    <TextGroup
      name="platform"
      label={translate('Landing zones')}
      validate={validateJsonObject}
      rows={6}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-2">
          {translate(
            'By the names components use as their target: the provider and region of each, as a JSON object. Empty for an OpenStack zone named vm.',
          )}
          <ExampleButton name="platform" example={PLATFORM_EXAMPLE} />
        </span>
      }
    />
    <TextGroup
      name="networks"
      label={translate('Network mappings')}
      validate={validateJsonObject}
      rows={4}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-2">
          {translate(
            'Where each network of the system lands on the target, by its name, as a JSON object.',
          )}
          <ExampleButton name="networks" example={NETWORKS_EXAMPLE} />
        </span>
      }
    />
  </StepModal>
);

const ReviewStep: FC<WizardStepProps> = (props) => {
  const values = props.values as TargetValues;
  return (
    <StepModal {...props}>
      <RefusalJump props={props} fieldSteps={FIELD_STEPS} />
      <PropertyList variant="summary" data-testid="dr-target-review">
        <PropertyItem label={translate('Name')} value={values.name} />
        <PropertyItem
          label={translate('Target offering')}
          value={values.target_offering?.name}
        />
        <PropertyItem
          label={translate('Target project')}
          value={values.target_project?.name}
        />
        <PropertyItem
          label={translate('Capability descriptor')}
          value={values.capability_name}
        />
        <PropertyItem
          label={translate('Landing zones')}
          value={
            values.platform?.trim()
              ? propVal.list(namesOf(values.platform))
              : translate('An OpenStack zone named vm')
          }
        />
        <PropertyItem
          label={translate('Network mappings')}
          value={propVal.list(namesOf(values.networks))}
        />
      </PropertyList>
    </StepModal>
  );
};

const getSteps = () => [
  { key: 'place', label: translate('Where restores land'), completed: false },
  {
    key: 'platform',
    label: translate('Platform and networks'),
    completed: false,
  },
  { key: 'review', label: translate('Review'), completed: false },
];

const WIZARD_FORMS = [PlaceStep, PlatformStep, ReviewStep];

/**
 * Adds a restore target to the organization, or changes one. Opened from
 * the protection wizard, it goes back there when done.
 */
export const TargetWizard: FC<{
  resolve: {
    customer: string;
    profile?: DrProfile;
    onDone?(profile?: DrProfile): void;
  };
}> = ({ resolve: { customer, profile, onDone } }) => {
  const editing = Boolean(profile);
  const names = useCurrentNames(profile);
  const save = useManagedMutation<DrProfile, unknown, TargetValues>({
    mutationFn: (values) => {
      const body = toTargetRequest(values, customer, editing);
      return (
        profile
          ? infosystemDrProfilesPartialUpdate({
              path: { uuid: profile.uuid },
              body,
            })
          : infosystemDrProfilesCreate({ body: body as DrProfileRequest })
      ).then((response) => response.data as DrProfile);
    },
    successMessage: editing
      ? translate('The restore target has been updated.')
      : translate('The restore target has been added.'),
    errorMessage: translate('Unable to save the restore target.'),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
    closeModal: !onDone,
  });
  const initialValues = useMemo<TargetValues>(
    () => ({
      name: profile?.name || '',
      target_offering: profile?.target_offering
        ? {
            uuid: profile.target_offering,
            name: names.data?.offering || profile.target_offering,
          }
        : null,
      target_project: profile?.target_project
        ? {
            uuid: profile.target_project,
            name: names.data?.project || profile.target_project,
          }
        : null,
      capability_name: '',
      platform: toJsonText(profile?.platform),
      networks: toJsonText(profile?.networks),
    }),
    [profile, names.data],
  );
  const steps = useMemo(getSteps, []);
  return (
    <Wizard<TargetValues>
      title={
        editing
          ? translate('Edit restore target')
          : translate('Add restore target')
      }
      steps={steps}
      wizardForms={WIZARD_FORMS}
      initialValues={initialValues}
      data={{ customer }}
      submitLabel={translate('Save')}
      modalProps={{ iconNode: <CrosshairIcon weight="bold" /> }}
      renderFooter={
        onDone
          ? (props: WizardFooterRenderProps<TargetValues>) => (
              <>
                {props.step > 0 && (
                  <BaseButton
                    variant="tertiary"
                    size="lg"
                    className="me-auto"
                    label={translate('Back')}
                    iconNode={<CaretLeftIcon weight="bold" />}
                    onClick={props.onPrev}
                  />
                )}
                <BaseButton
                  variant="secondary"
                  size="lg"
                  label={translate('Back to protection')}
                  onClick={() => onDone()}
                />
                <SubmitButton
                  submitting={props.submitting}
                  label={
                    props.step === props.totalSteps - 1
                      ? translate('Save')
                      : translate('Next')
                  }
                  onClick={props.handleSubmit}
                />
              </>
            )
          : undefined
      }
      onSubmit={async (values) => {
        try {
          const created = await save.mutateAsync(values);
          onDone?.(created as DrProfile);
        } catch (error) {
          return toSubmitErrors(error, Object.keys(FIELD_STEPS));
        }
      }}
    />
  );
};
