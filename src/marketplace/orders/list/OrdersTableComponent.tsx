import { FC } from 'react';
import {
  marketplaceOrdersFacetsList,
  marketplaceOrdersList,
  MarketplaceOrdersListData,
  OrderDetails,
} from 'waldur-js-client';

import { Badge, Tooltip } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import {
  limitEntries,
  PublicResourcesLimits,
} from '@/marketplace/resources/list/PublicResourcesLimits';
import { TableDropdownToggle } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table, { TableColumns } from '@/table/Table';
import { TableProps } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { OrderProviderActions } from '../actions/OrderProviderActions';
import { shouldHideProviderActions } from '../actions/selectors';
import { OrderStateField } from '../details/OrderStateField';
import { createOrderStateOptions } from '../OrderStates';

import { OrderCommunicationCell } from './OrderCommunicationCell';
import { OrdersListExpandableRow } from './OrdersListExpandableRow';
import { OrderTablePlaceholderActions } from './OrderTablePlaceholderActions';
import { OrderTypeCell } from './OrderTypeCell';
import { getOrderTypeOptions } from './OrderTypeFilter';

interface OrdersTableComponentProps extends Partial<TableProps<OrderDetails>> {
  table: string;
  hideColumns?: 'organization'[];
  filter: MarketplaceOrdersListData['query'];
  initialFilters?;
}

const mandatoryFields: MarketplaceOrdersListData['query']['field'] = [
  'uuid',
  // Row actions
  'state',
  'provider_uuid',
  'marketplace_resource_uuid',
  // Expandable row
  'project_description',
  'customer_uuid',
  'project_uuid',
  'offering_name',
  'attributes',
  'resource_name',
  'type',
  'plan_name',
  'attachment',
  'request_comment',
  // Where an allocation's order came from, and its offering's components
  // to name the awarded limits by
  'award',
  'offering_uuid',
  // Approval badge
  'auto_approved',
  // Communication column
  'provider_message',
  'consumer_message',
  'provider_message_updated_at',
  'consumer_message_updated_at',
  'consumer_message_attachment',
  // Provider action visibility + the site-agent rejection warning
  'offering_type',
  'offering_plugin_options',
  // Order summary shown in the approve/reject dialogs, which must identify the
  // order even when the matching columns are hidden.
  'project_name',
  'customer_name',
];

// What each order filter can still take; see OrdersListFilter.
const orderFacets = { fetch: marketplaceOrdersFacetsList };

const formatName = (row: OrderDetails) => {
  if (typeof row.attributes['name'] === 'string' && row.attributes['name']) {
    return row.attributes['name'];
  }
  return row.resource_name || row.uuid;
};

export const OrdersTableComponent: FC<OrdersTableComponentProps> = ({
  table,
  filter,
  hideColumns = [],
  initialFilters,
  ...rest
}) => {
  const props = useTable({
    table,
    fetchData: createFetcher(marketplaceOrdersList),
    facets: orderFacets,
    filter,
    queryField: 'query',
    mandatoryFields,
    initialFilters,
  });

  const columns: TableColumns<OrderDetails> = [
    {
      title: translate('Name'),
      render: ({ row }) => (
        <Link
          state="marketplace-orders.details"
          params={{ order_uuid: row.uuid }}
          label={formatName(row)}
        />
      ),

      keys: ['attributes'],
      id: 'name',
      copyField: formatName,
      export: formatName,
    },
    {
      title: translate('Created at'),
      render: ({ row }) => formatDateTime(row.created),
      orderField: 'created',
      keys: ['created'],
      id: 'created',
      optional: true,
      export: (row) => formatDateTime(row.created),
    },
    {
      title: translate('Created by'),
      render: ({ row }) => row.created_by_full_name || row.created_by_username,
      keys: ['created_by_full_name', 'created_by_username'] as Array<
        keyof OrderDetails
      >,

      id: 'created_by',
      optional: true,
      export: (row) => row.created_by_full_name || row.created_by_username,
    },
    {
      title: translate('State'),
      render: ({ row }) => (
        <OrderStateField order={row} shape="pill" tone="outline" hasBullet />
      ),
      orderField: 'state',
      keys: ['state'],
      filter: 'state',
      inlineFilter: (row) =>
        createOrderStateOptions().find((op) => op.value === row.state),
      id: 'state',
    },
    {
      title: translate('Communication'),
      render: OrderCommunicationCell,
      keys: ['provider_message', 'consumer_message'] as Array<
        keyof OrderDetails
      >,
      id: 'communication',
    },
    {
      title: translate('Type'),
      render: OrderTypeCell,
      keys: ['type'],
      filter: 'type',
      inlineFilter: (row) =>
        getOrderTypeOptions().find((op) => op.value === row.type),
      id: 'type',
    },
    {
      title: translate('Project'),
      render: ({ row }) => row.project_name,
      keys: ['project_name'],
      filter: 'project',
      inlineFilter: (row) => ({
        name: row.project_name,
        uuid: row.project_uuid,
      }),
      id: 'project',
      optional: true,
    },
    !hideColumns.includes('organization') && {
      title: translate('Client organization'),
      render: ({ row }) => row.customer_name,
      keys: ['customer_name'],
      filter: 'organization',
      inlineFilter: (row) => ({
        name: row.customer_name,
        uuid: row.customer_uuid,
      }),
      id: 'client_organization',
      optional: true,
    },
    {
      // Requested component limits: what a reviewer needs in order to approve,
      // and otherwise one page load per order. Exported as a flat "key: value"
      // list rather than the raw dict so a review spreadsheet stays readable.
      title: translate('Limits'),
      render: PublicResourcesLimits,
      export: (row) => renderFieldOrDash(limitEntries(row.limits).join(', ')),
      keys: ['limits'],
      exportKeys: ['limits'],
      id: 'limits',
      optional: true,
    },
    {
      title: translate('Approved at'),
      render: ({ row }) =>
        row.consumer_reviewed_at
          ? formatDateTime(row.consumer_reviewed_at)
          : DASH_ESCAPE_CODE,
      orderField: 'consumer_reviewed_at',
      keys: ['consumer_reviewed_at'],
      id: 'approved_at',
      export: (row) =>
        row.consumer_reviewed_at
          ? formatDateTime(row.consumer_reviewed_at)
          : DASH_ESCAPE_CODE,
    },
    {
      title: translate('Approved by'),
      render: ({ row }) => {
        const name =
          row.consumer_reviewed_by_full_name ||
          row.consumer_reviewed_by_username ||
          DASH_ESCAPE_CODE;
        return (
          <span className="inline-flex items-center gap-1.5">
            {name}
            {row.auto_approved ? (
              <Tooltip
                label={
                  row.auto_approved_by_rule_scope === 'customer'
                    ? translate("By the organization's auto-approval rule")
                    : translate("By the project's auto-approval rule")
                }
              >
                <Badge variant="purple" shape="pill" tone="outline">
                  {translate('Auto-approved')}
                </Badge>
              </Tooltip>
            ) : null}
          </span>
        );
      },
      keys: [
        'consumer_reviewed_by_full_name',
        'consumer_reviewed_by_username',
        'auto_approved',
        'auto_approved_by_rule_scope',
      ],
      id: 'approved_by',
      optional: true,
      export: (row) =>
        row.consumer_reviewed_by_full_name ||
        row.consumer_reviewed_by_username ||
        DASH_ESCAPE_CODE,
    },
  ];

  return (
    <Table<OrderDetails>
      {...props}
      columns={columns}
      placeholderActions={<OrderTablePlaceholderActions />}
      verboseName={translate('Orders')}
      hasQuery={true}
      showPageSizeSelector={true}
      initialSorting={{ field: 'created', mode: 'desc' }}
      enableExport={true}
      expandableRow={OrdersListExpandableRow}
      rowActions={({ row }) =>
        row.state === 'pending-provider' && !shouldHideProviderActions(row) ? (
          <OrderProviderActions order={row} refetch={props.fetch} size="sm" />
        ) : (
          <TableDropdownToggle size="sm" disabled tooltip />
        )
      }
      hasOptionalColumns
      {...rest}
    />
  );
};
