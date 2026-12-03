import { useMemo } from 'react';
import { createLoadOptions } from 'waldur-api-client';
import { AsyncSelectField, required, withFormGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Customer, customersList } from 'waldur-js-client';

const AsyncSelectGroup = withFormGroup(AsyncSelectField);

interface OrganizationGroupProps {
  onChange?(customer: Customer): void;
  isDisabled: boolean;
}

export const OrganizationGroup = ({
  onChange,
  isDisabled,
}: OrganizationGroupProps) => {
  const loadOrganizations = useMemo(
    () =>
      createLoadOptions(customersList, 'query', {
        field: [
          'uuid',
          'name',
          'url',
          'customer_unallocated_credit',
          'project_metadata_checklist',
          'default_affiliations',
        ],
        o: 'name',
      }),
    [],
  );
  return (
    <AsyncSelectGroup
      name="customer"
      label={translate('Organization')}
      required
      validate={required}
      placeholder={translate('Select...')}
      loadOptions={loadOrganizations}
      getOptionLabel={(option) => option.name}
      getOptionValue={(option) => option.url}
      noOptionsMessage={() => translate('No organizations')}
      isDisabled={isDisabled}
      onChange={onChange}
    />
  );
};
