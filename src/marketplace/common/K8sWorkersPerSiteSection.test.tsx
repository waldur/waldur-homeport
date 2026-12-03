import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DatacenterConfiguration } from './k8s-types';
import { K8sWorkersPerSiteSection } from './K8sWorkersPerSiteSection';

const FLAVORS = [
  {
    name: 'm1.small',
    cores: 2,
    ram: 4096,
    disk: 10240,
    sites: [
      { offering_uuid: 'tallinn', flavor_uuid: 'tallinn-small' },
      { offering_uuid: 'tartu', flavor_uuid: 'tartu-small' },
    ],
  },
];

const datacenters: DatacenterConfiguration[] = ['tallinn', 'tartu'].map(
  (uuid, index) => ({
    id: `datacenter-${index + 1}`,
    name: `Datacenter ${index + 1}`,
    openstack_infrastructure: { uuid, name: uuid },
    node_groups: [
      {
        id: `dc${index + 1}-worker-1`,
        type: 'worker' as const,
        node_count: 2,
        disk_config: { system_disk_size_gb: 20 } as any,
        openstack_flavor: {
          uuid: `${uuid}-small`,
          name: 'm1.small',
          vcpus: 2,
          ram: 4096,
          disk: 10240,
        },
      },
    ],
  }),
);

describe('K8sWorkersPerSiteSection', () => {
  it('shows the bounds and sets the count on every site', async () => {
    const onChange = vi.fn();
    render(
      <K8sWorkersPerSiteSection
        datacenters={datacenters}
        defaultConfigs={
          { min_workers_per_site: 1, max_workers_per_site: 5 } as any
        }
        commonFlavors={FLAVORS}
        onChange={onChange}
      />,
    );

    expect(screen.getByText('Between 1 and 5 on every site.')).toBeVisible();

    const input = screen.getByRole('spinbutton');
    // The props are not updated, so replace the shown count in one go.
    await userEvent.tripleClick(input);
    await userEvent.keyboard('4');

    const [next] = onChange.mock.calls.at(-1);
    expect(next.map((dc) => dc.node_groups[0].node_count)).toEqual([4, 4]);
    expect(next.map((dc) => dc.node_groups[0].openstack_flavor.uuid)).toEqual([
      'tallinn-small',
      'tartu-small',
    ]);
  });
});
