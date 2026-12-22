import { FC, useEffect, useMemo, useRef } from 'react';
import {
  marketplaceComponentUserUsagesList,
  MarketplaceComponentUserUsagesListData,
  OfferingComponent,
  ProjectUser,
  Resource,
} from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { formatMonth } from '@/core/dateUtils';
import { formatUsageValue } from '@/core/formatNumber';
import { translate } from '@/i18n';
import { createClientPaginatedFetcher, createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { TableRequest, TableWithPortal } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';

import {
  ResourceUsageFilter,
  RESOURCE_USAGE_FILTER_FORM_ID,
} from './ResourceUsageFilter';

// Not the key of the total usages table: tables sharing one share its sorting,
// and the two endpoints order by different fields and refuse each other's.
const TABLE = 'ResourceUserUsageTable';

const fetchUserUsages = createFetcher(marketplaceComponentUserUsagesList);

// The API matches one username, by substring. Several exact ones are picked
// here, from all the rows the other filters leave, in the server's order.
const fetchSelectedUserUsages = async (request: TableRequest) => {
  const { usernames, ...query } = request.filter;
  if (!usernames) {
    return fetchUserUsages(request);
  }
  const rows = await getAllPages((page) =>
    marketplaceComponentUserUsagesList({
      query: { ...query, page, page_size: MAX_PAGE_SIZE },
      signal: request.options?.signal,
    }),
  );
  return createClientPaginatedFetcher(
    rows.filter((row) => usernames.includes(row.username)),
  )({ ...request, filter: {} });
};

export const ResourceComponentUserUsageTable: FC<
  TableWithPortal<{
    resource: Pick<Resource, 'uuid'>;
    offeringComponent: Pick<
      OfferingComponent,
      'type' | 'name' | 'measured_unit'
    >;
    users?: Pick<ProjectUser, 'offering_user_username'>[];
  }>
> = ({ portal, ...props }) => {
  const values = useFilterValues(TABLE);
  const filterForm = values;

  const filter = useMemo(() => {
    const result: MarketplaceComponentUserUsagesListData['query'] & {
      usernames?: string[];
    } = {
      username: filterForm?.username,
      billing_period_month: filterForm?.billing_period?.value?.month,
      billing_period_year: filterForm?.billing_period?.value?.year,
      resource_uuid: props.resource.uuid,
    };
    if (props.offeringComponent?.type) {
      result.type = props.offeringComponent.type;
    }
    if (props.users?.length) {
      result.usernames = props.users.map((user) => user.offering_user_username);
    }
    return result;
  }, [
    props.resource.uuid,
    filterForm?.username,
    filterForm?.billing_period,
    props.offeringComponent?.type,
    props.users,
  ]);

  const tableProps = useTable({
    table: TABLE,
    syncFiltersToURL: true,
    fetchData: fetchSelectedUserUsages,
    filter,
  });
  // The table resets the page for its own filters, not for one from outside.
  const { resetPagination } = tableProps;
  const shownUsersRef = useRef(props.users);
  useEffect(() => {
    if (shownUsersRef.current !== props.users) {
      shownUsersRef.current = props.users;
      resetPagination();
    }
  }, [props.users, resetPagination]);

  const columns = [
    {
      title: translate('Username'),
      render: ({ row }) => <>{row.username}</>,
      filter: 'username',
      orderField: 'username',
    },
    {
      title: translate('Date'),
      render: ({ row }) => <>{formatMonth(row.billing_period)}</>,
      filter: 'billing_period',
      orderField: 'component_usage__billing_period',
    },
    {
      title: `${props.offeringComponent.name} / ${props.offeringComponent.measured_unit}`,
      render: ({ row }) => <>{formatUsageValue(row.usage)}</>,
      orderField: 'usage',
    },
  ];

  return (
    <Table
      {...tableProps}
      columns={columns}
      filters={<ResourceUsageFilter />}
      portal={portal}
      hasActionBar={false}
      cardBordered={false}
      fullWidth
      formId={RESOURCE_USAGE_FILTER_FORM_ID}
    />
  );
};
