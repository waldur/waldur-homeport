import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceResourcesDeleteUser } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ResourceRoleRowActions } from './ResourceRoleRowActions';
import { ResourceUsersList } from './ResourceUsersList';

const tableProps = vi.hoisted(() => ({ current: null as any }));

// Capture what the list hands the table: the question is whether rows get
// actions, not how the table draws them.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ rows: [], fetch: vi.fn(), pagination: {} }),
}));
vi.mock('waldur-table/src/BaseTable', () => ({
  default: (props: any) => {
    tableProps.current = props;
    return null;
  },
}));

const resource = {
  uuid: 'resource-uuid',
  url: '/api/marketplace-resources/resource-uuid/',
  name: 'My resource',
  project_uuid: 'project-uuid',
  customer_uuid: 'customer-uuid',
};

const roleOn = (
  scope_type: string,
  scope_uuid: string,
  role_name = 'SCOPE.MANAGER',
  uuid = 'viewer-uuid',
) =>
  ({
    uuid,
    is_staff: false,
    permissions: [{ scope_type, scope_uuid, role_name }],
  }) as any;

const member = {
  uuid: 'member-uuid',
  full_name: 'Jane Roe',
  username: 'jane',
  role_name: 'res_admin',
  role_uuid: 'res-admin-uuid',
  expiration_time: null,
  roles: [
    {
      role_name: 'res_admin',
      role_uuid: 'res-admin-uuid',
      expiration_time: null,
    },
  ],
};

const ROLES = [
  {
    name: 'SCOPE.MANAGER',
    permissions: [
      PermissionEnum.CREATE_RESOURCE_PERMISSION,
      PermissionEnum.UPDATE_RESOURCE_PERMISSION,
      PermissionEnum.DELETE_RESOURCE_PERMISSION,
    ],
  },
  {
    name: 'SCOPE.INVITER',
    permissions: [PermissionEnum.CREATE_RESOURCE_PERMISSION],
  },
  {
    name: 'SCOPE.UPDATER',
    permissions: [PermissionEnum.UPDATE_RESOURCE_PERMISSION],
  },
  {
    name: 'SCOPE.REMOVER',
    permissions: [PermissionEnum.DELETE_RESOURCE_PERMISSION],
  },
  { name: 'res_admin', description: 'Resource admin', permissions: [] },
  { name: 'res_viewer', description: 'Resource viewer', permissions: [] },
];

describe('ResourceUsersList row actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tableProps.current = null;
    (ENV as any).roles = ROLES;
  });

  it.each([
    ['staff', { is_staff: true, permissions: [] }],
    ['an organization manager', roleOn('customer', 'customer-uuid')],
    ['a project manager', roleOn('project', 'project-uuid')],
    ['a manager on the resource', roleOn('resource', 'resource-uuid')],
  ])('are offered to %s', (_, user) => {
    vi.mocked(useUser).mockReturnValue(user as any);
    renderWithProviders(<ResourceUsersList resource={resource} />);
    expect(tableProps.current.rowActions).toBeTypeOf('function');
  });

  it('are not offered without the team permission', () => {
    vi.mocked(useUser).mockReturnValue(roleOn('resource', 'other-resource'));
    renderWithProviders(<ResourceUsersList resource={resource} />);
    expect(tableProps.current.rowActions).toBeUndefined();
  });

  it('are not offered for the create permission alone', () => {
    vi.mocked(useUser).mockReturnValue(
      roleOn('resource', 'resource-uuid', 'SCOPE.INVITER'),
    );
    renderWithProviders(<ResourceUsersList resource={resource} />);
    expect(tableProps.current.rowActions).toBeUndefined();
  });
});

describe('ResourceRoleRowActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (ENV as any).roles = ROLES;
    vi.mocked(useUser).mockReturnValue(roleOn('resource', 'resource-uuid'));
  });

  const renderActions = (row: any = member, refetch = vi.fn()) =>
    renderWithProviders(
      <ResourceRoleRowActions
        row={row}
        resourceUuid="resource-uuid"
        projectUuid="project-uuid"
        customerUuid="customer-uuid"
        refetch={refetch}
      />,
    );

  const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Actions' }));
  };

  it('renders nothing for a row without a direct resource role', () => {
    renderActions({ ...member, role_name: null, role_uuid: null, roles: [] });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('opens the expiration dialog for the direct resource role', async () => {
    const user = userEvent.setup();
    renderActions();
    await openMenu(user);
    await user.click(
      await screen.findByRole('menuitem', { name: /Update expiration/ }),
    );

    expect(useModal().openDialog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        resolve: expect.objectContaining({
          row: expect.objectContaining({
            scope_type: 'resource',
            scope_uuid: 'resource-uuid',
            user_uuid: 'member-uuid',
            role_name: 'res_admin',
          }),
        }),
      }),
    );
  });

  it('removes the direct resource role and refetches', async () => {
    vi.mocked(marketplaceResourcesDeleteUser).mockResolvedValue({} as any);
    const refetch = vi.fn();
    const user = userEvent.setup();
    renderActions(member, refetch);

    await openMenu(user);
    // The confirmation resolves at once under the shared modal mock.
    await user.click(await screen.findByRole('menuitem', { name: /Remove/ }));

    await waitFor(() =>
      expect(marketplaceResourcesDeleteUser).toHaveBeenCalledWith({
        path: { uuid: 'resource-uuid' },
        body: { user: 'member-uuid', role: 'res_admin' },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('offers each action only with its own permission', async () => {
    const user = userEvent.setup();
    vi.mocked(useUser).mockReturnValue(
      roleOn('resource', 'resource-uuid', 'SCOPE.UPDATER'),
    );
    const { unmount } = renderActions();
    await openMenu(user);
    expect(
      await screen.findByRole('menuitem', { name: /Update expiration/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /Remove/ }),
    ).not.toBeInTheDocument();
    unmount();

    vi.mocked(useUser).mockReturnValue(
      roleOn('resource', 'resource-uuid', 'SCOPE.REMOVER'),
    );
    renderActions();
    await openMenu(user);
    expect(
      await screen.findByRole('menuitem', { name: /Remove/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /Update expiration/ }),
    ).not.toBeInTheDocument();
  });

  it('hides the menu on the viewer’s own row', () => {
    vi.mocked(useUser).mockReturnValue(
      roleOn('resource', 'resource-uuid', 'SCOPE.MANAGER', 'member-uuid'),
    );
    renderActions();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    [
      'an organization manager',
      roleOn('customer', 'customer-uuid', 'SCOPE.MANAGER', 'member-uuid'),
    ],
    ['staff', { uuid: 'member-uuid', is_staff: true, permissions: [] }],
  ])('keeps the menu on the own row of %s', (_, viewer) => {
    vi.mocked(useUser).mockReturnValue(viewer as any);
    renderActions();
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });

  it('offers removal per role when there are several', async () => {
    const user = userEvent.setup();
    renderActions({
      ...member,
      roles: [
        ...member.roles,
        {
          role_name: 'res_viewer',
          role_uuid: 'res-viewer-uuid',
          expiration_time: null,
        },
      ],
    });

    await openMenu(user);
    expect(
      await screen.findByRole('menuitem', { name: /Remove Resource admin/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: /Remove Resource viewer/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', {
        name: /Update expiration of Resource viewer/,
      }),
    ).toBeInTheDocument();
  });
});
