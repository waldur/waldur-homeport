import { useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTable } from '@/table/useTable';
import { useProject } from '@/workspace/hooks';

import { ProjectLimitUsageBasedResources } from './ProjectLimitUsageBasedResources';

vi.mock('waldur-table/src/useTable', () => ({ useTable: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn() }));
vi.mock('@/table/useFilterValues', () => ({ useFilterValues: () => ({}) }));
vi.mock('@/table/generated/ProjectResourcesFilter', () => ({
  ProjectResourcesFilter: () => null,
  selectProjectResourcesFilter: () => ({}),
  ProjectResourcesFilterFormId: 'ProjectResourcesFilter',
}));

let tableProps: any;
vi.mock('@/table/Table', () => ({
  default: (props: any) => {
    tableProps = props;
    return null;
  },
}));

// A storage offering billed by a limit on capacity plus metered inode usage.
const storageOffering = {
  uuid: 'offering-uuid',
  components: [
    {
      type: 'inodes_usage',
      name: 'Inodes',
      billing_type: 'usage',
      measured_unit: 'inodes',
      factor: 1,
    },
    {
      type: 'storage',
      name: 'Storage',
      billing_type: 'limit',
      measured_unit: 'TB',
      factor: 1,
    },
  ],
  plans: [],
};

const storageResource = {
  uuid: 'resource-uuid',
  offering_uuid: 'offering-uuid',
  offering_name: 'Storage',
  limits: { storage: 10 },
  limit_usage: { storage: 4 },
  current_usages: { inodes_usage: 123456 },
};

describe('ProjectLimitUsageBasedResources', () => {
  beforeEach(() => {
    vi.mocked(useProject).mockReturnValue({ uuid: 'project-uuid' } as any);
    vi.mocked(useTable).mockReturnValue({
      rows: [storageResource],
      fetch: vi.fn(),
    } as any);
    vi.mocked(useQuery).mockReturnValue({
      data: [storageOffering],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);
  });

  it('asks for resources with exactly one limit component, whatever else they have', () => {
    render(<ProjectLimitUsageBasedResources />);

    const { filter } = vi.mocked(useTable).mock.calls[0][0] as any;
    expect(filter).toMatchObject({
      project_uuid: 'project-uuid',
      limit_component_count: 1,
    });
    expect(filter).not.toHaveProperty('only_limit_based');
    expect(filter).not.toHaveProperty('component_count');
  });

  it('shows the limit component of an offering that also meters usage', () => {
    render(<ProjectLimitUsageBasedResources />);

    const column = tableProps.columns.find(
      (c) => c && c.title === 'Used/total units',
    );
    render(<>{column.render({ row: storageResource })}</>);

    expect(screen.getByText('4/10 TB')).toBeInTheDocument();
  });
});
