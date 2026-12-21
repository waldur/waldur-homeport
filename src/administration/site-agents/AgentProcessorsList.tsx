import { FC } from 'react';
import {
  AgentProcessor,
  marketplaceSiteAgentProcessorsList,
} from 'waldur-js-client';

import { Code } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { TableWithPortal } from '@/table/types';
import { useTable } from '@/table/useTable';

import { AgentProcessorRowActions } from './AgentProcessorRowActions';

const mandatoryFields: Array<keyof AgentProcessor> = [
  'uuid',
  'url',
  'service',
  'service_name',
  'name',
  'backend_type',
  'backend_version',
  'last_run',
  'created',
];

export const AgentProcessorsList: FC<TableWithPortal> = ({ portal }) => {
  const tableProps = useTable({
    table: 'AgentProcessorsList',
    fetchData: createFetcher(marketplaceSiteAgentProcessorsList),
    queryField: 'name',
    mandatoryFields,
  });

  const columns: Column<AgentProcessor>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => <span className="text-primary">{row.name}</span>,
      keys: ['name'],
      id: 'name',
    },
    {
      title: translate('Service'),
      render: ({ row }) => <>{row.service_name || DASH_ESCAPE_CODE}</>,
      keys: ['service_name'],
      id: 'service_name',
    },
    {
      title: translate('Backend type'),
      render: ({ row }) => (
        <Code className="text-brand">{row.backend_type}</Code>
      ),
      keys: ['backend_type'],
      id: 'backend_type',
    },
    {
      title: translate('Backend version'),
      render: ({ row }) => <>{row.backend_version || DASH_ESCAPE_CODE}</>,
      keys: ['backend_version'],
      id: 'backend_version',
    },
    {
      title: translate('Last run'),
      render: ({ row }) => (
        <>{row.last_run ? formatDateTime(row.last_run) : DASH_ESCAPE_CODE}</>
      ),
      keys: ['last_run'],
      id: 'last_run',
    },
    {
      title: translate('Created'),
      render: ({ row }) => <>{formatDateTime(row.created)}</>,
      keys: ['created'],
      id: 'created',
    },
  ];

  return (
    <Table<AgentProcessor>
      {...tableProps}
      columns={columns}
      title={translate('Agent processors')}
      verboseName={translate('agent processors')}
      hasQuery
      enableExport
      rowActions={({ row }) => (
        <AgentProcessorRowActions row={row} refetch={tableProps.fetch} />
      )}
      portal={portal}
      hasActionBar={false}
      cardBordered={false}
      fullWidth
    />
  );
};
