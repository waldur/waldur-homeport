import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';
import { useProject, useUser } from '@/workspace/hooks';

import { ProjectCostPolicies } from './ProjectCostPolicies';

vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ fetch: vi.fn(), rows: [] }),
}));

let tableProps;
vi.mock('@/table/Table', () => ({
  default: (props) => {
    tableProps = props;
    return null;
  },
}));

const project = { uuid: 'p', customer_uuid: 'c', name: 'Climate' } as any;

const renderAs = (
  scope_type: string,
  scope_uuid: string,
  role_name: string,
) => {
  vi.mocked(useUser).mockReturnValue({
    permissions: [{ scope_type, scope_uuid, role_name }],
  } as any);
  renderWithProviders(<ProjectCostPolicies />);
};

describe('ProjectCostPolicies', () => {
  beforeEach(() => {
    vi.mocked(useProject).mockReturnValue(project);
  });

  it('is read-only for a project role', () => {
    renderAs('project', 'p', 'PROJECT.MEMBER');
    expect(tableProps.tableActions).toBeNull();
    expect(tableProps.rowActions).toBeNull();
  });

  it('lets an owner manage policies, starting with this project', () => {
    renderAs('customer', 'c', 'CUSTOMER.OWNER');
    expect(tableProps.rowActions).toBeTruthy();
    expect(tableProps.tableActions.props.project).toBe(project);
  });
});
