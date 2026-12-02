import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { K8sDatacenterCard } from './K8sDatacenterCard';

const datacenter = {
  id: 'datacenter-1',
  name: 'Datacenter 1',
  openstack_infrastructure: { uuid: 'tallinn', name: 'Tallinn' },
  node_groups: [
    {
      id: 'dc1-worker-1',
      type: 'worker' as const,
      node_count: 2,
      openstack_flavor: {
        uuid: 'tallinn-small',
        name: 'm1.small',
        vcpus: 4,
        ram: 8192,
        disk: 10240,
      },
      disk_config: { system_disk_size_gb: 20, data_disk_size_gb: 100 } as any,
    },
  ],
};

describe('K8sDatacenterCard with workers per site', () => {
  it('lists the site workers in place of the node groups', () => {
    renderWithProviders(
      <K8sDatacenterCard
        datacenter={datacenter}
        index={0}
        topology="1-datacenter"
        defaultConfigs={{}}
        loadBalancer={false}
        fixedSite
        hideNodeGroups
        onUpdate={() => {}}
      />,
    );

    expect(screen.getByText('2 workers, m1.small')).toBeInTheDocument();
    expect(screen.getByText('8 vCPU, 16GB RAM')).toBeInTheDocument();
    expect(screen.queryByText('Add node group')).not.toBeInTheDocument();
  });
});
