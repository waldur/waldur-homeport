import { FC, useMemo } from 'react';
import { infosystemsList } from 'waldur-js-client';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useTitle } from '@/navigation/title';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermissionOnAnyScope } from '@/permissions/hasPermission';
import { createFetcher } from '@/table/api';
import {
  InfosystemsFilter,
  InfosystemsFilterFormId,
  selectInfosystemsFilter,
} from '@/table/generated/InfosystemsFilter';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';

import { InfosystemsTable } from './InfosystemsTable';

const InfosystemCreateWizard = lazyComponent(() =>
  import('./discover/InfosystemCreateWizard').then((module) => ({
    default: module.InfosystemCreateWizard,
  })),
);

/** Every infosystem the user can see, across organizations. */
export const InfosystemsGlobalList: FC = () => {
  useTitle(translate('Infosystems'), '', 'browser');
  const user = useUser();
  const values = useFilterValues(InfosystemsFilterFormId);
  const filter = useMemo(() => selectInfosystemsFilter(values), [values]);
  const tableProps = useTable({
    table: InfosystemsFilterFormId,
    fetchData: createFetcher(infosystemsList),
    filter,
    queryField: 'name',
    syncFiltersToURL: true,
  });
  // The dialog asks for the organization, where the role is checked again.
  const canCreate = hasPermissionOnAnyScope(
    user,
    PermissionEnum.CREATE_INFOSYSTEM,
  );

  return (
    <InfosystemsTable
      {...tableProps}
      showOrganization
      filters={<InfosystemsFilter />}
      tableActions={
        canCreate ? (
          <CreateModalButton
            dialog={InfosystemCreateWizard}
            size="xl"
            resolve={{ refetch: tableProps.fetch }}
            title={translate('Add infosystem')}
          />
        ) : null
      }
    />
  );
};
