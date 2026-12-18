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

import { canCreateInfosystemsSomewhere } from './permissions';
import { StartFromTemplateButton } from './StartFromTemplateButton';
import { SystemsTable } from './SystemsTable';

const AddInfosystemWizard = lazyComponent(() =>
  import('./AddInfosystemWizard').then((module) => ({
    default: module.AddInfosystemWizard,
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
    <SystemsTable
      {...tableProps}
      showOrganization
      standalone
      filters={<InfosystemsFilter />}
      tableActions={
        canCreate ? (
          <>
            <StartFromTemplateButton />
            <CreateModalButton
              dialog={AddInfosystemWizard}
              size="xl"
              resolve={{ refetch: tableProps.fetch }}
            />
          </>
        ) : null
      }
    />
  );
};
