import { FunctionComponent, useMemo } from 'react';
import {
  OpenStackFloatingIp,
  openstackFloatingIpsList,
  OpenstackFloatingIpsListData,
} from 'waldur-js-client';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { ActionButtonResource } from '@/resource/actions/ActionButtonResource';
import { ResourceState } from '@/resource/state/ResourceState';
import { ResourceSummary } from '@/resource/summary/ResourceSummary';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { INSTANCE_TYPE } from '../constants';
import { CreateFloatingIpAction } from '../openstack-tenant/actions/CreateFloatingIpAction';
import { PullFloatingIpsAction } from '../openstack-tenant/actions/PullFloatingIpsAction';

import { DestroyBulkFloatingIpsAction } from './DestroyBulkFloatingIpsAction';

export const FloatingIpsList: FunctionComponent<{ resourceScope }> = ({
  resourceScope,
}) => {
  const filter = useMemo(
    (): OpenstackFloatingIpsListData['query'] => ({
      tenant_uuid: resourceScope.uuid,
      field: [
        'uuid',
        'url',
        'name',
        'description',
        'created',
        'error_message',
        'resource_type',
        'state',
        'service_name',
        'runtime_state',
        'address',
        'external_address',
        'instance_uuid',
        'instance_name',
        'project_uuid',
        'port_fixed_ips',
        'backend_id',
        'dns_name',
        'dns_domain',
      ],
    }),
    [resourceScope],
  );
  const tableProps = useTable({
    table: 'openstack-floating-ips',
    fetchData: createFetcher(openstackFloatingIpsList),
    queryField: 'query',
    filter,
  });
  return (
    <Table<OpenStackFloatingIp>
      {...tableProps}
      columns={[
        {
          title: translate('Floating IP'),
          render: ({ row }) => <>{row.name}</>,
          copyField: (row) => row.name || '',
        },
        {
          title: translate('State'),
          render: ({ row }) => <ResourceState resource={row} />,
        },
        {
          title: translate('Internal address'),
          render: ({ row }) => (
            <>
              {row.port_fixed_ips && row.port_fixed_ips.length > 0
                ? row.port_fixed_ips.map((fip) => fip.ip_address).join(', ')
                : 'N/A'}
            </>
          ),
          copyField: (row) =>
            row.port_fixed_ips && row.port_fixed_ips.length > 0
              ? row.port_fixed_ips.map((fip) => fip.ip_address).join(', ')
              : '',
        },
        {
          title: translate('DNS name'),
          // Only where Neutron publishes floating IPs in Designate.
          visible: (tableProps.rows ?? []).some((row) => row.dns_name),
          render: ({ row }) => (
            <>
              {renderFieldOrDash(
                row.dns_name ? `${row.dns_name}.${row.dns_domain}` : null,
              )}
            </>
          ),
          copyField: (row) =>
            row.dns_name ? `${row.dns_name}.${row.dns_domain}` : '',
        },
        {
          title: translate('Mapped public IP'),
          // Only where the provider maps floating IPs into a public range.
          visible: (tableProps.rows ?? []).some((row) => row.external_address),
          render: ({ row }) => <>{renderFieldOrDash(row.external_address)}</>,
          copyField: (row) => row.external_address || '',
        },
        {
          title: translate('Instance'),
          render: ({ row }) => {
            if (!row.instance_uuid) {
              return <>{translate('Not assigned')}</>;
            }
            return (
              <Link
                state="marketplace-resource-details"
                params={{
                  uuid: row.project_uuid,
                  resource_uuid: row.instance_uuid,
                  resource_type: INSTANCE_TYPE,
                }}
                label={row.instance_name}
              />
            );
          },
        },
      ]}
      hasQuery
      verboseName={translate('floating IPs')}
      title={translate('Floating IPs')}
      showPageSizeSelector
      tableActions={
        <div className="flex gap-1.5">
          <PullFloatingIpsAction resource={resourceScope} />
          <CreateFloatingIpAction
            resource={resourceScope}
            refetch={tableProps.fetch}
          />
        </div>
      }
      rowActions={({ row }) => (
        <ActionButtonResource url={row.url} refetch={tableProps.fetch} />
      )}
      enableMultiSelect
      multiSelectActions={DestroyBulkFloatingIpsAction}
      expandableRow={({ row }) => <ResourceSummary resource={row} />}
    />
  );
};
