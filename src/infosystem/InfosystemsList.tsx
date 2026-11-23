import { PlusCircleIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { infosystemsList } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { useTable } from '@/table/useTable';
import { useCustomer } from '@/workspace/hooks';

import { useCanCreateInfosystems } from './hooks';
import { InfosystemsTable } from './InfosystemsTable';

/** The infosystems of the organization in the workspace. */
export const InfosystemsList: FC = () => {
  const customer = useCustomer();
  const canCreate = useCanCreateInfosystems(customer?.uuid);
  const filter = useMemo(
    () => ({ customer_uuid: customer?.uuid }),
    [customer?.uuid],
  );
  const router = useRouter();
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
          <BaseButton
            variant="primary"
            iconNode={<PlusCircleIcon weight="bold" />}
            label={translate('Add infosystem')}
            onClick={() =>
              router.stateService.go('organization-infosystem-create', {
                uuid: customer.uuid,
              })
            }
          />
        ) : null
      }
    />
  );
};
