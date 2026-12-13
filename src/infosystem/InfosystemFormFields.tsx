import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo } from 'react';
import { useForm, useFormState } from 'react-final-form';
import {
  customersList,
  EnvironmentKindEnum,
  InfosystemEnvironment,
  InfosystemStateEnum,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import {
  organizationAutocomplete,
  projectAutocomplete,
} from '@/marketplace/common/autocompletes';

import { getKindOptions } from './environments';
import { getStateOptions } from './utils';

interface NamedRef {
  uuid: string;
  name?: string;
}

export interface InfosystemFormValues {
  /** Asked for only where the organization is not known already. */
  customer?: NamedRef | null;
  name: string;
  description?: string;
  project?: NamedRef | null;
  kind?: EnvironmentKindEnum;
  state?: InfosystemStateEnum;
  /** In percent, as the API takes it: 99.9. */
  availability_target?: number | string | null;
}

/** Not in the SDK yet: a decimal string in percent, or null for none. */
type InfosystemWithTarget = InfosystemEnvironment & {
  availability_target?: string | null;
};

/** 0 < target ≤ 100, up to three decimals, as the API accepts it. */
export const validateAvailabilityTarget = (value?: number | string | null) => {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > 100) {
    return translate('Enter a percentage above 0 and at most 100.');
  }
  if (!/^\d+(\.\d{1,3})?$/.test(String(value))) {
    return translate('Use at most three decimals.');
  }
  return undefined;
};

export const toInfosystemFormValues = (
  row?: InfosystemEnvironment,
): InfosystemFormValues =>
  row
    ? {
        name: row.name,
        description: row.description,
        project: row.project
          ? { uuid: row.project, name: row.project_name }
          : null,
        kind: row.kind,
        state: row.state,
        availability_target:
          (row as InfosystemWithTarget).availability_target ?? null,
      }
    : { name: '', state: 'draft', kind: 'production' };

/** The body of a create or a partial update; the organization is added on create. */
export const toInfosystemBody = (values: InfosystemFormValues) => ({
  name: values.name,
  description: values.description || '',
  project: values.project?.uuid || null,
  kind: values.kind,
  state: values.state,
  availability_target:
    values.availability_target === undefined ||
    values.availability_target === null ||
    values.availability_target === ''
      ? null
      : String(values.availability_target),
});

const ProjectField: FC<{ customerUuid?: string; disabled?: boolean }> = ({
  customerUuid,
  disabled,
}) => {
  const loadProjects = useMemo(
    () => projectAutocomplete(customerUuid),
    [customerUuid],
  );
  return (
    <AsyncSelectGroup
      name="project"
      label={translate('Project')}
      description={translate(
        'Limit the infosystem to one project, or leave empty for the whole organization.',
      )}
      placeholder={
        customerUuid
          ? translate('Whole organization')
          : translate('Select an organization first')
      }
      loadOptions={loadProjects}
      // The cached pages belong to the organization they were loaded for.
      cacheUniqs={[customerUuid]}
      defaultOptions={Boolean(customerUuid)}
      getOptionValue={(option) => option.uuid}
      getOptionLabel={(option) => option.name || option.uuid}
      noOptionsMessage={() => translate('No projects found')}
      isClearable
      isDisabled={disabled || !customerUuid}
    />
  );
};

/** The user's organization when they have exactly one, else null. */
const useOnlyOrganization = (): NamedRef | null => {
  const { data } = useQuery({
    queryKey: ['infosystem', 'only-organization'],
    queryFn: () =>
      customersList({
        query: { field: ['uuid', 'name'], page_size: 2 },
      }).then((response) => {
        const rows = response?.data || [];
        return rows.length === 1 ? rows[0] : null;
      }),
    staleTime: 60 * 1000,
  });
  return data ?? null;
};

/** The organization, for a form that does not know it yet. Choosing one
 * clears what belonged to the previous one: the project, by default. */
export const OrganizationField: FC<{
  disabled?: boolean;
  onChange?: () => void;
}> = ({ disabled, onChange }) => {
  const form = useForm<InfosystemFormValues>();
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
  const onlyOrganization = useOnlyOrganization();
  // With one organization to choose from there is nothing to ask: take it,
  // unless the field already holds a choice.
  useEffect(() => {
    if (onlyOrganization && !form.getState().values.customer) {
      form.change('customer', onlyOrganization);
    }
  }, [onlyOrganization, form]);
  return (
    <AsyncSelectGroup
      name="customer"
      label={translate('Organization')}
      loadOptions={loadOrganizations}
      defaultOptions
      getOptionValue={(option) => option.uuid}
      getOptionLabel={(option) => option.name || option.uuid}
      noOptionsMessage={() => translate('No organizations found')}
      required
      validate={required}
      isClearable={false}
      isDisabled={disabled}
      onChange={onChange ?? (() => form.change('project', null))}
    />
  );
};

/**
 * The fields of an infosystem, for the create and edit dialogs and the
 * Manage page. `customerUuid` is the organization when it is known; without
 * it the form asks for one first.
 */
export const InfosystemFormFields: FC<{
  customerUuid?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}> = ({ customerUuid, disabled, autoFocus }) => {
  const { values } = useFormState<InfosystemFormValues>({
    subscription: { values: true },
  });
  const organizationUuid = customerUuid || values.customer?.uuid;
  return (
    <>
      {!customerUuid && <OrganizationField disabled={disabled} />}
      <StringGroup
        name="name"
        label={translate('Name')}
        required
        validate={required}
        autoFocus={autoFocus}
        disabled={disabled}
      />
      <TextGroup
        name="description"
        label={translate('Description')}
        disabled={disabled}
      />
      <ProjectField customerUuid={organizationUuid} disabled={disabled} />
      <SelectGroup
        name="kind"
        label={translate('Environment')}
        description={translate(
          'Production, staging, test or development: an infosystem runs one or more.',
        )}
        options={getKindOptions()}
        simpleValue
        isClearable={false}
        isDisabled={disabled}
      />
      <NumberGroup
        name="availability_target"
        label={translate('Availability target (%)')}
        description={translate(
          'The share of time the service should be up, such as 99.9. The Resilience tab then says whether the promises of its offerings meet it.',
        )}
        min={0}
        max={100}
        step={0.001}
        placeholder={translate('e.g. 99.9')}
        validate={validateAvailabilityTarget}
        disabled={disabled}
      />
      <SelectGroup
        name="state"
        label={translate('State')}
        options={getStateOptions()}
        simpleValue
        isClearable={false}
        isDisabled={disabled}
        spaceless
      />
    </>
  );
};
