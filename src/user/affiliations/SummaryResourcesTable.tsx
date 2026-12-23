import { FC, useMemo } from 'react';
import {
  marketplaceResourcesList,
  MarketplaceResourcesListData,
  Project,
  Resource,
} from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { ResourceNameField } from '@/marketplace/resources/list/ResourceNameField';
import {
  RESOURCE_STATE_FIELDS,
  ResourceStateField,
} from '@/marketplace/resources/list/ResourceStateField';
import { getStates } from '@/marketplace/resources/list/ResourceStateFilter';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { Customer } from '@/workspace/types';

import { ResourcesListActions } from './ResourcesListActions';

const mandatoryFields: MarketplaceResourcesListData['query']['field'] = [
  'uuid',
  'name',
  'category_title',
  'offering_name',
  'customer_name',
  'project_name',
  'created',
  ...RESOURCE_STATE_FIELDS,
  'terminated_at', // Resource details popup
  'resource_type', // MultiTerminateAction
];

interface OwnProps {
  scope: Customer | Project;
  context: 'organization' | 'project';
}

export const SummaryResourcesTable: FC<OwnProps> = ({ scope, context }) => {
  const filter = useMemo(
    () => ({
      state: getStates().map((state) => state.value),
      ...(context === 'organization'
        ? { customer_uuid: scope.uuid }
        : { project_uuid: scope.uuid }),
    }),
    [scope],
  );
  const tableProps = useTable({
    table:
      (context === 'organization'
        ? 'OrganizationResources'
        : 'ProjectResources') +
      '-' +
      scope.uuid,
    fetchData: createFetcher(marketplaceResourcesList),
    filter,
    mandatoryFields,
  });

  return (
    <Table<Resource>
      {...tableProps}
      columns={[
        {
          title: translate('Name'),
          render: ({ row }) => <ResourceNameField row={row} hasStateColumn />,
          orderField: 'name',
        },
        {
          title: translate('Category'),
          render: ({ row }) => <>{row.category_title}</>,
        },
        {
          title: translate('Offering'),
          render: ({ row }) => <>{row.offering_name}</>,
        },
        {
          title: translate('Project'),
          render: ({ row }) => <>{row.project_name}</>,
        },
        {
          title: translate('Created at'),
          render: ({ row }) => <>{formatDateTime(row.created)}</>,
          orderField: 'created',
        },
        {
          title: translate('State'),
          render: ({ row }) => (
            <ResourceStateField resource={row} shape="pill" tone="outline" />
          ),

          orderField: 'state',
        },
      ]}
      verboseName={translate('Resources')}
      initialSorting={{ field: 'name', mode: 'asc' }}
      hasActionBar={false}
      cardBordered={false}
      hoverShadow={false}
      initialPageSize={5}
      minHeight="auto"
      rowActions={ResourcesListActions}
    />
  );
};
