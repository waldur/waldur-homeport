import { FC, useMemo } from 'react';
import { infosystemsList } from 'waldur-js-client';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { useTable } from '@/table/useTable';
import { useCustomer } from '@/workspace/hooks';

import { useCanCreateInfosystems } from './hooks';
import { InfosystemsTable } from './InfosystemsTable';

const InfosystemCreateWizard = lazyComponent(() =>
  import('./discover/InfosystemCreateWizard').then((module) => ({
    default: module.InfosystemCreateWizard,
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
    <InfosystemsTable
      {...tableProps}
      tableActions={
        canCreate ? (
          <CreateModalButton
            dialog={InfosystemCreateWizard}
            size="xl"
            resolve={{ customer, refetch: tableProps.fetch }}
            title={translate('Add infosystem')}
          />
        ) : null
      }
    />
  );
};
