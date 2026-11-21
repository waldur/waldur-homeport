import { FC, useMemo } from 'react';
import { infosystemsList } from 'waldur-js-client';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useTitle } from '@/navigation/title';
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
import { canCreateInfosystemsSomewhere } from './permissions';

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
  // Only a role on an organization counts: a project role shows its
  // organization's infosystems, never adds one.
  const canCreate = canCreateInfosystemsSomewhere(user);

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
