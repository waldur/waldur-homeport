import { FunctionComponent, useMemo } from 'react';
import {
  OpenStackDnsZone,
  openstackDnsZonesList,
  OpenstackDnsZonesListData,
} from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { translate } from '@/i18n';
import { ResourceRowActions } from '@/resource/actions/ResourceRowActions';
import { ResourceState } from '@/resource/state/ResourceState';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { CreateDnsZoneAction } from './CreateDnsZoneAction';
import { DnsZoneExpandableRow } from './DnsZoneExpandableRow';
import { PullDnsZonesAction } from './PullDnsZonesAction';

export const DnsZoneSharingBadge: FunctionComponent<{
  zone: OpenStackDnsZone;
}> = ({ zone }) => {
  if (!zone.is_owned) {
    return <Badge variant="info">{translate('Shared with this tenant')}</Badge>;
  }
  const count = zone.shares?.length ?? 0;
  if (count === 1) {
    return (
      <Badge variant="secondary">{translate('Shared with 1 tenant')}</Badge>
    );
  }
  if (count > 1) {
    return (
      <Badge variant="secondary">
        {translate('Shared with {count} tenants', { count })}
      </Badge>
    );
  }
  return <>{renderFieldOrDash(null)}</>;
};

export const DnsZonesList: FunctionComponent<{ resourceScope }> = ({
  resourceScope,
}) => {
  const filter = useMemo(
    (): OpenstackDnsZonesListData['query'] => ({
      tenant_uuid: resourceScope.uuid,
    }),
    [resourceScope],
  );
  const props = useTable({
    table: 'openstack-dns-zones',
    fetchData: createFetcher(openstackDnsZonesList),
    filter,
  });
  return (
    <Table<OpenStackDnsZone>
      {...props}
      columns={[
        {
          title: translate('Name'),
          render: ({ row }) => row.name,
          copyField: (row) => row.name,
          orderField: 'name',
        },
        {
          title: translate('Records'),
          render: ({ row }) => row.recordset_count,
          copyField: null,
        },
        {
          title: translate('Default TTL'),
          render: ({ row }) => renderFieldOrDash(row.ttl),
          copyField: null,
        },
        {
          title: translate('Sharing'),
          render: ({ row }) => <DnsZoneSharingBadge zone={row} />,
          copyField: null,
        },
        {
          title: translate('State'),
          render: ({ row }) => <ResourceState resource={row} />,
          className: 'sm:w-2/12',
        },
      ]}
      rowActions={({ row }) => (
        <ResourceRowActions resource={row} refetch={props.fetch} />
      )}
      expandableRow={DnsZoneExpandableRow}
      title={translate('DNS zones')}
      verboseName={translate('DNS zones')}
      initialSorting={{ field: 'name', mode: 'asc' }}
      showPageSizeSelector={true}
      tableActions={
        <div className="flex gap-1.5">
          <PullDnsZonesAction resource={resourceScope} refetch={props.fetch} />
          <CreateDnsZoneAction resource={resourceScope} refetch={props.fetch} />
        </div>
      }
    />
  );
};
