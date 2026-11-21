import { FC, useMemo } from 'react';
import { infosystemsList } from 'waldur-js-client';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { useTable } from '@/table/useTable';
import { useCustomer } from '@/workspace/hooks';

import { useCanManageInfosystems } from './hooks';
import { InfosystemsTable } from './InfosystemsTable';

const InfosystemFormDialog = lazyComponent(() =>
  import('./InfosystemFormDialog').then((module) => ({
    default: module.InfosystemFormDialog,
  })),
);

/** The infosystems of the organization in the workspace. */
export const InfosystemsList: FC = () => {
  const customer = useCustomer();
  const canManage = useCanManageInfosystems(customer?.uuid);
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
    <InfosystemsTable
      {...tableProps}
      tableActions={
        canManage ? (
          <CreateModalButton
            dialog={InfosystemFormDialog}
            resolve={{ customer, refetch: tableProps.fetch }}
            title={translate('Add infosystem')}
          />
        ) : null
      }
    />
  );
};
