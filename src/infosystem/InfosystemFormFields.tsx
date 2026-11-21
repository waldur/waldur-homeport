import { FC, useMemo } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { Infosystem, InfosystemStateEnum } from 'waldur-js-client';

import { required } from '@/core/validators';
import { AsyncSelectGroup, SelectGroup, StringGroup, TextGroup } from '@/form';
import { translate } from '@/i18n';
import {
  organizationAutocomplete,
  projectAutocomplete,
} from '@/marketplace/common/autocompletes';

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
  external_ref?: string;
  state?: InfosystemStateEnum;
}

export const toInfosystemFormValues = (
  row?: Infosystem,
): InfosystemFormValues =>
  row
    ? {
        name: row.name,
        description: row.description,
        project: row.project
          ? { uuid: row.project, name: row.project_name }
          : null,
        external_ref: row.external_ref,
        state: row.state,
      }
    : { name: '', state: 'draft' };

/** The body of a create or a partial update; the organization is added on create. */
export const toInfosystemBody = (values: InfosystemFormValues) => ({
  name: values.name,
  description: values.description || '',
  project: values.project?.uuid || null,
  external_ref: values.external_ref || '',
  state: values.state,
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

const OrganizationField: FC<{ disabled?: boolean }> = ({ disabled }) => {
  const form = useForm<InfosystemFormValues>();
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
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
      onChange={() => form.change('project', null)}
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
      <StringGroup
        name="external_ref"
        label={translate('External reference')}
        description={translate(
          'Identifier of the system in an external register.',
        )}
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
