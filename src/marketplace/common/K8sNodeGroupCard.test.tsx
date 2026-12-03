import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DatacenterNodeGroup } from './k8s-types';
import { K8sNodeGroupCard } from './K8sNodeGroupCard';

const storageGroup = (vcpus: number, ramGb: number): DatacenterNodeGroup => ({
  id: 'dc1-storage-1',
  type: 'storage',
  node_count: 3,
  openstack_flavor: {
    uuid: 'flavor',
    name: 'flavor',
    vcpus,
    ram: ramGb * 1024,
    disk: 20480,
  },
  disk_config: {
    system_disk_size_gb: 20,
    data_disk_size_gb: 100,
    virtual_san_disk_size_gb: 500,
  },
});

const switchProfile = async (
  nodeGroup: DatacenterNodeGroup,
  profile: string,
) => {
  const onUpdate = vi.fn();
  render(
    <K8sNodeGroupCard
      nodeGroup={nodeGroup}
      index={0}
      datacenterName="Datacenter 1"
      offeringUuid="tallinn"
      onUpdate={onUpdate}
      onRemove={vi.fn()}
      canRemove={false}
      defaultConfigs={{ minimal_worker_vcpus: 2, minimal_worker_ram_gb: 4 }}
    />,
  );
  await userEvent.click(screen.getByText('Dedicated storage'));
  await userEvent.click(screen.getByText(profile));
  return onUpdate.mock.calls[0][0];
};

const switchToWorker = (nodeGroup: DatacenterNodeGroup) =>
  switchProfile(nodeGroup, 'Dedicated worker');

describe('K8sNodeGroupCard profile switch', () => {
  it('drops a flavor too small for worker nodes', async () => {
    const updates = await switchToWorker(storageGroup(1, 2));

    expect(updates.type).toBe('worker');
    expect(updates).toHaveProperty('openstack_flavor', undefined);
  });

  it('keeps a flavor that meets the worker minimums', async () => {
    const updates = await switchToWorker(storageGroup(4, 8));

    expect(updates.type).toBe('worker');
    expect(updates).not.toHaveProperty('openstack_flavor');
  });

  it('offers the three profiles', async () => {
    render(
      <K8sNodeGroupCard
        nodeGroup={storageGroup(4, 8)}
        index={0}
        datacenterName="Datacenter 1"
        offeringUuid="tallinn"
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        canRemove={false}
      />,
    );
    await userEvent.click(screen.getByText('Dedicated storage'));

    expect(screen.getByText('Dedicated worker')).toBeInTheDocument();
    expect(screen.getByText('Combined worker + storage')).toBeInTheDocument();
  });

  it('holds a combined group to the worker minimums', async () => {
    const updates = await switchProfile(
      storageGroup(1, 2),
      'Combined worker + storage',
    );

    expect(updates.type).toBe('combined');
    expect(updates).toHaveProperty('openstack_flavor', undefined);
  });

  it('gives a combined group a virtual SAN disk', async () => {
    const updates = await switchProfile(
      storageGroup(4, 8),
      'Combined worker + storage',
    );

    expect(updates.disk_config.virtual_san_disk_size_gb).toBeGreaterThan(0);
    // The application data disk of a worker, not a storage node's.
    expect(updates.disk_config.data_disk_size_gb).toBe(100);
  });
});
