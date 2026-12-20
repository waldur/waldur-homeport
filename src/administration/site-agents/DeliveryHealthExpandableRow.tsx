import { FC, useMemo } from 'react';
import {
  DeliveryAffectedResource,
  marketplaceSiteAgentDeliveryHealthResourcesList,
  OfferingDeliveryHealth,
} from 'waldur-js-client';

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
    render: ({ row }) => (
      <Badge variant="warning">{getDeliveryProblemLabel(row.problem)}</Badge>
    ),
    id: 'problem',
  },
  {
    title: translate('Reason'),
    render: ({ row }) => <>{row.reason}</>,
    // A sentence support has to read whole: wrap it instead of truncating.
    ellipsis: false,
    id: 'reason',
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
