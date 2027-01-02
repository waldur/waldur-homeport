import { FC, useMemo } from 'react';
import {
  OpenStackDnsRecordSet,
  OpenStackDnsZone,
  openstackDnsRecordsetsList,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { ResourceRowActions } from '@/resource/actions/ResourceRowActions';
import { ResourceState } from '@/resource/state/ResourceState';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { CreateRecordSetAction } from './CreateRecordSetAction';

const RecordSetsTable: FC<{ zone: OpenStackDnsZone; refetchZone?(): void }> = ({
  zone,
  refetchZone,
}) => {
  const filter = useMemo(() => ({ zone_uuid: zone.uuid }), [zone.uuid]);
  const tableProps = useTable({
    table: `openstack-dns-recordsets-${zone.uuid}`,
    fetchData: createFetcher(openstackDnsRecordsetsList),
    filter,
  });
  const refetch = () => {
    tableProps.fetch();
    refetchZone?.();
  };
  return (
    <Table<OpenStackDnsRecordSet>
      {...tableProps}
      columns={[
        {
          title: translate('Name'),
          render: ({ row }) => row.name,
          copyField: (row) => row.name,
        },
        {
          title: translate('Type'),
          render: ({ row }) => row.record_type,
          copyField: null,
        },
        {
          title: translate('Records'),
          render: ({ row }) => row.records.join(', '),
          copyField: (row) => row.records.join('\n'),
        },
        {
          title: translate('TTL'),
          render: ({ row }) => renderFieldOrDash(row.ttl),
          copyField: null,
        },
        {
          title: translate('State'),
          render: ({ row }) => <ResourceState resource={row} />,
        },
      ]}
      rowActions={({ row }) => (
        <ResourceRowActions resource={row} refetch={refetch} />
      )}
      title={translate('Records')}
      verboseName={translate('records')}
      tableActions={<CreateRecordSetAction resource={zone} refetch={refetch} />}
      minHeight="auto"
      initialPageSize={10}
    />
  );
};

export const DnsZoneExpandableRow: FC<{
  row: OpenStackDnsZone;
  fetch?(): void;
}> = ({ row, fetch }) => (
  <ExpandableContainer>
    <PropertyList variant="summary">
      <PropertyItem label={translate('Contact email')} value={row.email} />
      <PropertyItem label={translate('Serial')} value={row.serial} />
      <PropertyItem
        label={translate('Owner project')}
        value={row.is_owned ? translate('This tenant') : row.owner_project_id}
      />
      <PropertyItem
        label={translate('Shared with')}
        value={propVal.list(
          row.shares?.map(
            (share) => share.target_tenant_name || share.target_project_id,
          ),
          { display: 'stack' },
        )}
        hideIfEmpty
      />
    </PropertyList>
    <RecordSetsTable zone={row} refetchZone={fetch} />
  </ExpandableContainer>
);
