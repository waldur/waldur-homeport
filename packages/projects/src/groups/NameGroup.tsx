import { useCallback } from 'react';
import { StringGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, LoadingSpinner } from 'waldur-ui';

import { useProjectCreateOptions } from '../config';
import {
  getProjectNameRestrictionHint,
  validateProjectName,
} from '../projectName';

interface NameGroupProps {
  customer;
  loading?: boolean;
  error?: unknown;
  refetch?: () => void;
}

export const NameGroup = ({
  customer,
  loading,
  error,
  refetch,
}: NameGroupProps) => {
  const { config } = useProjectCreateOptions();
  // Validate receives (value, allValues, meta); the async uniqueness check
  // runs only while this field is focused.
  const validate = useCallback(
    (value, _allValues, meta) => {
      if (meta && !meta.active) {
        return undefined;
      }
      return validateProjectName(value, { customer }, config);
    },
    [customer, config],
  );
  return (
    <StringGroup
      label={translate('Project name')}
      required
      tooltip={getProjectNameRestrictionHint(config)}
      quickAction={
        error ? (
          <BaseButton
            variant="text-primary"
            size="sm"
            label={translate('Reload the projects')}
            onClick={() => refetch?.()}
          />
        ) : loading ? (
          <div className="mb-1.5 flex items-center gap-1.5">
            <small className="text-quaternary">
              {translate('Loading projects')}
            </small>
            <LoadingSpinner className="size-5" />
          </div>
        ) : null
      }
      name="name"
      placeholder={translate('e.g. Community Health Outreach')}
      description={translate('This name will be visible in accounting data.')}
      validate={validate}
    />
  );
};
