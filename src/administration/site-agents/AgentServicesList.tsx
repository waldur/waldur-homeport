import { FC } from 'react';
import {
  AgentService,
  marketplaceSiteAgentServicesList,
} from 'waldur-js-client';

import { BadgeVariant, Code } from 'waldur-ui';
import { Badge } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { TableWithPortal } from '@/table/types';
import { useTable } from '@/table/useTable';

import { AgentServiceExpandableRow } from './AgentServiceExpandableRow';
import { AgentServiceRowActions } from './AgentServiceRowActions';

const mandatoryFields: Array<keyof AgentService> = [
  'uuid',
  'url',
  'identity',
  'identity_name',
  'name',
  'mode',
  'state',
  'created',
  'modified',
  'processors',
];

const getStateBadgeVariant = (state: string): BadgeVariant => {
  switch (state) {
    case 'Active':
      return 'success';
    case 'Idle':
      return 'warning';
    case 'Error':
      return 'danger';
    default:
      return 'neutral';
  }
};

export const AgentServicesList: FC<TableWithPortal> = ({ portal }) => {
  const tableProps = useTable({
    table: 'AgentServicesList',
    fetchData: createFetcher(marketplaceSiteAgentServicesList),
    queryField: 'name',
    mandatoryFields,
  });

  const columns: Column<AgentService>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => <span className="text-primary">{row.name}</span>,
      keys: ['name'],
      id: 'name',
    },
    {
      title: translate('Agent identity'),
      render: ({ row }) => <>{row.identity_name || DASH_ESCAPE_CODE}</>,
      keys: ['identity_name'],
      id: 'identity_name',
    },
    {
      title: translate('Mode'),
      render: ({ row }) => (
        <Code className="text-quaternary">{row.mode || DASH_ESCAPE_CODE}</Code>
      ),
      keys: ['mode'],
      id: 'mode',
    },
    {
      title: translate('State'),
      render: ({ row }) => (
        <Badge
          variant={getStateBadgeVariant(row.state)}
          shape="pill"
          tone="outline"
        >
          {row.state}
        </Badge>
      ),
      keys: ['state'],
      id: 'state',
    },
    {
      title: translate('Processors'),
      render: ({ row }) => <>{row.processors?.length || 0}</>,
      keys: ['processors'],
      id: 'processors_count',
    },
    {
      title: translate('Created'),
      render: ({ row }) => <>{formatDateTime(row.created)}</>,
      keys: ['created'],
      id: 'created',
    },
  ];

  return (
    <Table<AgentService>
      {...tableProps}
      columns={columns}
      title={translate('Agent services')}
      verboseName={translate('agent services')}
      hasQuery
      enableExport
      expandableRow={AgentServiceExpandableRow}
      rowActions={({ row }) => (
        <AgentServiceRowActions row={row} refetch={tableProps.fetch} />
      )}
      portal={portal}
      hasActionBar={false}
      cardBordered={false}
      fullWidth
    />
  );
};
