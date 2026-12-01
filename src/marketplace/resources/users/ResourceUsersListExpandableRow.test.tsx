import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceResourceProjectsDeleteUser } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ResourceUsersListExpandableRow } from './ResourceUsersListExpandableRow';

const tableProps = vi.hoisted(() => ({ current: null as any }));

// Capture the row actions the grant table gets, and render them on their own.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ rows: [], fetch: vi.fn(), pagination: {} }),
}));
vi.mock('@/table/Table', () => ({
  default: (props: any) => {
    tableProps.current = props;
    return null;
  },
}));

const grant = {
  uuid: 'rp-uuid-role-uuid',
  rp_uuid: 'rp-uuid',
  url: '/api/marketplace-resource-projects/rp-uuid/',
  name: 'Lab',
  role_name: 'rp_member',
  role_uuid: 'role-uuid',
  expiration_time: null,
};

const member = {
  uuid: 'member-uuid',
  full_name: 'Jane Roe',
  username: 'jane',
  role_name: null,
  resource_projects: [{ ...grant, uuid: 'rp-uuid' }],
};

const roleOn = (scope_type: string, scope_uuid: string, uuid = 'viewer') =>
  ({
    uuid,
    is_staff: false,
    permissions: [{ scope_type, scope_uuid, role_name: 'SCOPE.MANAGER' }],
  }) as any;

const renderGrantActions = (actor, refetch = vi.fn()) => {
  vi.mocked(useUser).mockReturnValue(actor);
  renderWithProviders(
    <ResourceUsersListExpandableRow
      row={member}
      resourceUuid="resource-uuid"
      projectUuid="project-uuid"
      customerUuid="customer-uuid"
      refetch={refetch}
    />,
  );
  renderWithProviders(tableProps.current.rowActions({ row: grant }));
};

describe('ResourceUsersListExpandableRow grant actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (ENV as any).roles = [
      {
        name: 'SCOPE.MANAGER',
        permissions: [
          PermissionEnum.UPDATE_RESOURCE_PROJECT_PERMISSION,
          PermissionEnum.DELETE_RESOURCE_PROJECT_PERMISSION,
        ],
      },
      { name: 'SCOPE.MEMBER', permissions: [] },
    ];
  });

  it('are offered to a project manager', () => {
    renderGrantActions(roleOn('project', 'project-uuid'));
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });

  it('are offered to a manager of that resource project', () => {
    renderGrantActions(roleOn('resource_project', 'rp-uuid'));
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });

  it('are hidden from a member without the team permission', () => {
    renderGrantActions({
      uuid: 'viewer',
      is_staff: false,
      permissions: [
        {
          scope_type: 'project',
          scope_uuid: 'project-uuid',
          role_name: 'SCOPE.MEMBER',
        },
      ],
    });
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });

  it('are hidden from a manager of the resource only', () => {
    renderGrantActions(roleOn('resource', 'resource-uuid'));
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });

  it('are shown on the own grant of an organization owner', () => {
    renderGrantActions(roleOn('customer', 'customer-uuid', 'member-uuid'));
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });

  it('give a Resource role neither update nor delete on a grant', () => {
    // The role carries both resource project permissions, but on the
    // resource: it does not reach the resource project's team.
    renderGrantActions(roleOn('resource', 'resource-uuid'));
    expect(
      screen.queryByRole('menuitem', { name: /Update expiration|Remove/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });

  it('are hidden on the viewer’s own grant', () => {
    renderGrantActions(roleOn('resource_project', 'rp-uuid', 'member-uuid'));
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });

  it('act on the grant’s resource project', async () => {
    vi.mocked(marketplaceResourceProjectsDeleteUser).mockResolvedValue(
      {} as any,
    );
    const refetch = vi.fn();
    const user = userEvent.setup();
    renderGrantActions(roleOn('project', 'project-uuid'), refetch);

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('menuitem', { name: /Update expiration/ }),
    );
    expect(useModal().openDialog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        resolve: expect.objectContaining({
          row: expect.objectContaining({
            scope_type: 'resource_project',
            scope_uuid: 'rp-uuid',
            user_uuid: 'member-uuid',
            role_name: 'rp_member',
          }),
        }),
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Remove/ }));
    await waitFor(() =>
      expect(marketplaceResourceProjectsDeleteUser).toHaveBeenCalledWith({
        path: { uuid: 'rp-uuid' },
        body: { user: 'member-uuid', role: 'rp_member' },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });
});
