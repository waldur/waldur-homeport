import { useMemo } from 'react';
import { createLoadOptions } from 'waldur-api-client';
import { AsyncSelectField, withFormGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { affiliatedOrganizationsList } from 'waldur-js-client';
import { Badge } from 'waldur-ui';

import {
  coreSetting,
  ProjectCustomer,
  useProjectCreateOptions,
} from '../config';

const AsyncSelectGroup = withFormGroup(AsyncSelectField);

export const AffiliationGroup = ({
  customer,
}: {
  customer?: ProjectCustomer;
}) => {
  const { config, isStaff = false } = useProjectCreateOptions();
  const required = Boolean(
    coreSetting(config, 'AFFILIATION_REQUIRED_AT_PROJECT_CREATION'),
  );

  const customerDefaultUuids = useMemo(
    () =>
      new Set(
        (customer?.default_affiliations ?? [])
          .map((o) => o.uuid)
          .filter((u): u is string => Boolean(u)),
      ),
    [customer],
  );

  const validate = (value) =>
    required && !value ? translate('This field is required.') : undefined;

  const formatOptionLabel = (option: any) => (
    <span>
      {option.name}
      {option.abbreviation && (
        <span className="text-quaternary ms-1.5">({option.abbreviation})</span>
      )}
      {isStaff && customerDefaultUuids.has(option.uuid) && (
        <Badge variant="info" shape="pill" tone="outline" className="ms-1.5">
          {translate('Default')}
        </Badge>
      )}
    </span>
  );

  // Staff: full registry. Non-staff: server-side filtered to the customer's
  // default_affiliations via ?default_for_customer=<uuid>.
  const loadOptions = useMemo(
    () =>
      createLoadOptions(affiliatedOrganizationsList, 'query', {
        o: 'name',
        ...(isStaff ? {} : { default_for_customer: customer?.uuid }),
      }),
    [isStaff, customer],
  );

  return (
    <AsyncSelectGroup
      name="affiliation"
      label={translate('Affiliation')}
      required={required}
      validate={validate}
      // The cacheUniqs key makes AsyncSelect re-fetch the first page
      // when the customer changes (the underlying default list differs).
      cacheUniqs={[customer?.uuid, isStaff]}
      placeholder={translate('Select an affiliation...')}
      loadOptions={loadOptions}
      defaultOptions
      getOptionValue={(option) => option.uuid}
      getOptionLabel={(option) => option.name}
      formatOptionLabel={formatOptionLabel}
      isClearable={!required}
      noOptionsMessage={() =>
        isStaff
          ? translate('No affiliations found.')
          : translate('No affiliations are configured for this organization.')
      }
    />
  );
};
