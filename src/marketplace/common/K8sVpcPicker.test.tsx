import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceResourcesList,
  openstackNetworksList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { DatacenterConfiguration } from './k8s-types';
import { K8sVpcPicker } from './K8sVpcPicker';

const VPCS = [
  {
    uuid: 'vpc-a',
    name: 'vpc-a',
    backend_id: 'tenant-a',
    resource_uuid: 'tenant-a-uuid',
    offering_uuid: 'site-1',
    offering_name: 'Site 1',
  },
  {
    uuid: 'vpc-b',
    name: 'vpc-b',
    backend_id: 'tenant-b',
    resource_uuid: 'tenant-b-uuid',
    offering_uuid: 'site-2',
    offering_name: 'Site 2',
  },
];

const NETWORKS = [
  {
    uuid: 'net-1',
    name: 'internal',
    subnets: [{ uuid: 'sub-1', name: 'internal-sub', cidr: '10.0.0.0/24' }],
  },
];

const datacenter = (
  extra: Partial<DatacenterConfiguration> = {},
): DatacenterConfiguration => ({
  id: 'datacenter-1',
  name: 'Datacenter 1',
  node_groups: [
    {
      id: 'w',
      type: 'worker',
      node_count: 1,
      openstack_flavor: { uuid: 'f', name: 'f', vcpus: 4, ram: 8192, disk: 20 },
      disk_config: { system_disk_size_gb: 20, data_disk_size_gb: 100 },
    },
  ],
  ...extra,
});

const renderPicker = (
  value: DatacenterConfiguration,
  usedVpcUuids: string[] = [],
) => {
  const onUpdate = vi.fn();
  renderWithProviders(
    <K8sVpcPicker
      datacenter={value}
      projectUuid="project-1"
      usedVpcUuids={usedVpcUuids}
      onUpdate={onUpdate}
    />,
  );
  return onUpdate;
};

describe('K8sVpcPicker', () => {
  beforeEach(() => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: VPCS,
    } as any);
    vi.mocked(openstackNetworksList).mockResolvedValue({
      data: NETWORKS,
    } as any);
  });

  it("lists the project's VPCs in state OK", async () => {
    renderPicker(datacenter());

    await waitFor(() =>
      expect(marketplaceResourcesList).toHaveBeenCalledWith({
        query: expect.objectContaining({
          offering_type: 'OpenStack.Tenant',
          state: ['OK'],
          project_uuid: 'project-1',
        }),
      }),
    );
  });

  it('takes the site from the VPC picked and clears the flavors', async () => {
    const onUpdate = renderPicker(datacenter());

    await userEvent.click(await screen.findByText('Select VPC...'));
    await userEvent.click(await screen.findByText('vpc-a (Site 1)'));

    const updated = onUpdate.mock.calls[0][0];
    expect(updated.vpc).toEqual({
      uuid: 'vpc-a',
      name: 'vpc-a',
      backend_id: 'tenant-a',
    });
    expect(updated.openstack_infrastructure).toEqual({
      uuid: 'site-1',
      name: 'Site 1',
    });
    expect(updated.node_groups[0].openstack_flavor).toBeUndefined();
  });

  it('does not offer a VPC another datacenter uses', async () => {
    renderPicker(datacenter(), ['vpc-a']);

    await userEvent.click(await screen.findByText('Select VPC...'));

    expect(await screen.findByText('vpc-b (Site 2)')).toBeInTheDocument();
    expect(screen.queryByText('vpc-a (Site 1)')).not.toBeInTheDocument();
  });

  it("lists the picked VPC's networks and their subnets", async () => {
    const onUpdate = renderPicker(
      datacenter({
        vpc: { uuid: 'vpc-a', name: 'vpc-a' },
        network: { uuid: 'net-1', name: 'internal' },
      }),
    );

    await waitFor(() =>
      expect(openstackNetworksList).toHaveBeenCalledWith({
        query: expect.objectContaining({
          tenant_uuid: 'tenant-a-uuid',
          is_external: false,
        }),
      }),
    );
    await userEvent.click(await screen.findByText('Select subnet...'));
    await userEvent.click(
      await screen.findByText('internal-sub (10.0.0.0/24)'),
    );

    expect(onUpdate.mock.calls[0][0].subnet).toEqual({
      uuid: 'sub-1',
      name: 'internal-sub',
      cidr: '10.0.0.0/24',
    });
  });
});

describe('K8sVpcPicker scope', () => {
  beforeEach(() => {
    vi.mocked(marketplaceResourcesList).mockClear();
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: VPCS,
    } as any);
  });

  it('lists nothing until the project is known', async () => {
    renderWithProviders(
      <K8sVpcPicker
        datacenter={datacenter()}
        usedVpcUuids={[]}
        onUpdate={vi.fn()}
      />,
    );

    expect(
      await screen.findByText('Select a project first'),
    ).toBeInTheDocument();
    expect(marketplaceResourcesList).not.toHaveBeenCalled();
  });

  it("drops a VPC that is not the project's", async () => {
    const onUpdate = renderPicker(
      datacenter({
        vpc: { uuid: 'vpc-of-another-project', name: 'other' },
        network: { uuid: 'net-x', name: 'x' },
      }),
    );

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    const updated = onUpdate.mock.calls[0][0];
    expect(updated.vpc).toBeUndefined();
    expect(updated.network).toBeUndefined();
  });

  it('keeps a VPC that is listed', async () => {
    const onUpdate = renderPicker(
      datacenter({ vpc: { uuid: 'vpc-a', name: 'vpc-a' } }),
    );

    await screen.findByText('vpc-a (Site 1)');
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
