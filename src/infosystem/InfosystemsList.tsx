import { FC, useMemo } from 'react';
import { infosystemsList } from 'waldur-js-client';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { createFetcher } from '@/table/api';
import { useTable } from '@/table/useTable';
import { useCustomer } from '@/workspace/hooks';

import { useCanCreateInfosystems } from './hooks';
import { StartFromTemplateButton } from './StartFromTemplateButton';
import { SystemsTable } from './SystemsTable';

const AddInfosystemWizard = lazyComponent(() =>
  import('./AddInfosystemWizard').then((module) => ({
    default: module.AddInfosystemWizard,
  })),
);

/** The infosystems of the organization in the workspace. */
export const InfosystemsList: FC = () => {
  const customer = useCustomer();
  const canCreate = useCanCreateInfosystems(customer?.uuid);
  const filter = useMemo(
    () => ({ customer_uuid: customer?.uuid }),
    [customer?.uuid],
  );
  const tableProps = useTable({
    table: 'InfosystemsList',
    fetchData: createFetcher(infosystemsList),
    filter,
    queryField: 'name',
  });

  return (
    <SystemsTable
      {...tableProps}
      tableActions={
        canCreate ? (
          <>
            <StartFromTemplateButton customerUuid={customer?.uuid} />
            <CreateModalButton
              dialog={AddInfosystemWizard}
              size="xl"
              resolve={{ customer, refetch: tableProps.fetch }}
            />
          </>
        ) : null
      }
    />
  );
};
