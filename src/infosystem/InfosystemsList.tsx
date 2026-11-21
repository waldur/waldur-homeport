import { FC, useMemo } from 'react';
import { Infosystem, infosystemsList } from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { ProjectLink } from '@/project/ProjectLink';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useCustomer } from '@/workspace/hooks';

import { useCanManageInfosystems } from './hooks';
import {
  InfosystemDeleteAction,
  InfosystemEditAction,
} from './InfosystemActions';
import { getStateLabel } from './utils';

const InfosystemFormDialog = lazyComponent(() =>
  import('./InfosystemFormDialog').then((module) => ({
    default: module.InfosystemFormDialog,
  })),
);

const STATE_VARIANTS = {
  draft: 'neutral',
  active: 'success',
  retired: 'warning',
} as const;

export const InfosystemStateBadge: FC<{ state?: string }> = ({ state }) =>
  state ? (
    <Badge variant={STATE_VARIANTS[state] || 'neutral'}>
      {getStateLabel(state)}
    </Badge>
  ) : null;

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

  const columns = useMemo<Column<Infosystem>[]>(
    () => [
      {
        title: translate('Name'),
        orderField: 'name',
        render: ({ row }) => (
          <Link
            state="organization-infosystem-details"
            params={{ infosystem_uuid: row.uuid }}
            label={row.name}
          />
        ),
        export: 'name',
      },
      {
        title: translate('Project'),
        render: ({ row }) =>
          row.project ? (
            <ProjectLink row={{ uuid: row.project, name: row.project_name }} />
          ) : (
            translate('Whole organization')
          ),
        export: (row) => row.project_name || translate('Whole organization'),
      },
      {
        title: translate('State'),
        render: ({ row }) => <InfosystemStateBadge state={row.state} />,
        export: (row) => getStateLabel(row.state),
      },
      {
        title: translate('Components'),
        render: ({ row }) => row.components_count,
        export: 'components_count',
      },
      {
        title: translate('External reference'),
        render: ({ row }) => renderFieldOrDash(row.external_ref),
        export: 'external_ref',
      },
      {
        title: translate('Description'),
        render: ({ row }) => renderFieldOrDash(row.description),
        export: 'description',
      },
    ],
    [],
  );

  return (
    <Table<Infosystem>
      {...tableProps}
      columns={columns}
      title={translate('Infosystems')}
      verboseName={translate('infosystems')}
      hasQuery
      enableExport
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown
                row={row}
                refetch={tableProps.fetch}
                actions={[InfosystemEditAction, InfosystemDeleteAction]}
              />
            )
          : undefined
      }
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
