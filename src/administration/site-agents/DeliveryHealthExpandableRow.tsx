import { FC, useMemo } from 'react';
import {
  DeliveryAffectedResource,
  marketplaceSiteAgentDeliveryHealthResourcesList,
  OfferingDeliveryHealth,
} from 'waldur-js-client';

import { CellHint } from 'waldur-table';
import { Badge, Code } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';

import { getDeliveryProblemLabel } from './deliveryHealth';
import { DeliveryResourceActions } from './DeliveryHealthActions';
import { SyncProgressDetails } from './SyncProgress';

const columns: Column<DeliveryAffectedResource>[] = [
  {
    title: translate('Resource'),
    render: ({ row }) => (
      <>
        <Link
          state="marketplace-resource-details"
          params={{ resource_uuid: row.resource_uuid }}
          label={row.resource_name}
        />
        {row.backend_id ? (
          <Code className="text-quaternary ms-2">{row.backend_id}</Code>
        ) : null}
      </>
    ),
    id: 'resource_name',
  },
  {
    title: translate('Project'),
    render: ({ row }) => <>{row.project_name}</>,
    id: 'project_name',
  },
  {
    title: translate('Organization'),
    render: ({ row }) => <>{row.customer_name}</>,
    id: 'customer_name',
  },
  {
    title: translate('Problem'),
    // The reason (dates, reported and expected QoS) is a sentence: behind an
    // info icon it keeps the cell to one line.
    render: ({ row }) => (
      <CellHint hint={row.reason}>
        <Badge variant="warning">{getDeliveryProblemLabel(row.problem)}</Badge>
      </CellHint>
    ),
    id: 'problem',
  },
  {
    title: translate('Last sync'),
    render: ({ row }) => <>{formatDateTime(row.last_sync)}</>,
    id: 'last_sync',
  },
];

export const DeliveryHealthExpandableRow: FC<{
  row: OfferingDeliveryHealth;
}> = ({ row }) => {
  const filter = useMemo(
    () => ({ offering_uuid: row.offering_uuid }),
    [row.offering_uuid],
  );
  const tableProps = useTable({
    table: `site-agent-delivery-resources-${row.offering_uuid}`,
    fetchData: createFetcher(marketplaceSiteAgentDeliveryHealthResourcesList),
    filter,
  });
  return (
    <ExpandableContainer>
      <SyncProgressDetails row={row} />
      <Table<DeliveryAffectedResource>
        {...tableProps}
        columns={columns}
        verboseName={translate('resources')}
        emptyMessage={translate(
          'No resource of this offering is reported as not applied or not confirmed.',
        )}
        placeholderHasRetry={false}
        minHeight="auto"
        hideTitle
        hasActionBar={false}
        rowActions={({ row: resource }) => (
          <DeliveryResourceActions
            row={resource}
            reachesAgent={row.takes_resource_messages}
          />
        )}
      />
    </ExpandableContainer>
  );
};
