import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { canManageResourceTeam } from './canManageResourceTeam';
import { ResourceTeamAddDropdown } from './ResourceTeamAddDropdown';

const managerOn = (scope_type: string, scope_uuid: string) =>
  ({
    is_staff: false,
    permissions: [{ scope_type, scope_uuid, role_name: 'SCOPE.MANAGER' }],
  }) as any;

const scopes = {
  projectUuid: 'project-uuid',
  customerUuid: 'customer-uuid',
};

describe('canManageResourceTeam', () => {
  beforeEach(() => {
    (ENV as any).roles = [
      {
        name: 'SCOPE.MANAGER',
        permissions: [
          PermissionEnum.CREATE_RESOURCE_PERMISSION,
          PermissionEnum.CREATE_RESOURCE_PROJECT_PERMISSION,
        ],
      },
    ];
  });

  it('accepts the permission held on the resource itself', () => {
    expect(
      canManageResourceTeam(managerOn('resource', 'resource-uuid'), {
        scope: 'resource',
        scopeUuid: 'resource-uuid',
        ...scopes,
      }),
    ).toBe(true);
  });

  it('accepts the permission held on the resource project itself', () => {
    expect(
      canManageResourceTeam(managerOn('resource_project', 'rp-uuid'), {
        scope: 'resource_project',
        scopeUuid: 'rp-uuid',
        ...scopes,
      }),
    ).toBe(true);
  });

  it('still accepts the permission held on the project', () => {
    expect(
      canManageResourceTeam(managerOn('project', 'project-uuid'), {
        scope: 'resource',
        scopeUuid: 'resource-uuid',
        ...scopes,
      }),
    ).toBe(true);
  });

  it('refuses a role on another resource or resource project', () => {
    expect(
      canManageResourceTeam(managerOn('resource', 'other-resource'), {
        scope: 'resource',
        scopeUuid: 'resource-uuid',
        ...scopes,
      }),
    ).toBe(false);
    expect(
      canManageResourceTeam(managerOn('resource_project', 'other-rp'), {
        scope: 'resource_project',
        scopeUuid: 'rp-uuid',
        ...scopes,
      }),
    ).toBe(false);
  });

  it('does not let a resource role reach its resource projects', () => {
    expect(
      canManageResourceTeam(managerOn('resource', 'rp-uuid'), {
        scope: 'resource_project',
        scopeUuid: 'rp-uuid',
        ...scopes,
      }),
    ).toBe(false);
  });

  it('refuses a role whose permissions do not include the team permission', () => {
    (ENV as any).roles = [{ name: 'SCOPE.MANAGER', permissions: [] }];
    expect(
      canManageResourceTeam(managerOn('resource', 'resource-uuid'), {
        scope: 'resource',
        scopeUuid: 'resource-uuid',
        ...scopes,
      }),
    ).toBe(false);
  });
});

describe('ResourceTeamAddDropdown', () => {
  beforeEach(() => {
    (ENV as any).roles = [
      {
        name: 'SCOPE.MANAGER',
        permissions: [
          PermissionEnum.CREATE_RESOURCE_PERMISSION,
          PermissionEnum.CREATE_RESOURCE_PROJECT_PERMISSION,
        ],
      },
    ];
  });

  const renderDropdown = (
    scope: 'resource' | 'resource_project' = 'resource',
    scopeUuid = 'resource-uuid',
  ) =>
    renderWithProviders(
      <ResourceTeamAddDropdown
        scope={scope}
        scopeUuid={scopeUuid}
        scopeUrl={`/api/scopes/${scopeUuid}/`}
        scopeLabel="My scope"
        offering={{ uuid: 'offering-uuid' }}
        refetch={vi.fn()}
        {...scopes}
      />,
    );

  const openMenu = async () => {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button'));
    return screen.findByRole('menuitem', { name: /Invite/ });
  };

  it('offers only Invite to a manager whose only role is on the resource', async () => {
    vi.mocked(useUser).mockReturnValue(managerOn('resource', 'resource-uuid'));
    renderDropdown();
    expect(await openMenu()).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /Member/ }),
    ).not.toBeInTheDocument();
  });

  it('offers only Invite to a manager whose only role is on the resource project', async () => {
    vi.mocked(useUser).mockReturnValue(
      managerOn('resource_project', 'rp-uuid'),
    );
    renderDropdown('resource_project', 'rp-uuid');
    expect(await openMenu()).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /Member/ }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ['a project manager', managerOn('project', 'project-uuid')],
    ['an organization manager', managerOn('customer', 'customer-uuid')],
    ['staff', { is_staff: true, permissions: [] }],
  ])('offers Invite and Assign to %s', async (_, actor) => {
    vi.mocked(useUser).mockReturnValue(actor as any);
    renderDropdown();
    expect(await openMenu()).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: /Member/ }),
    ).toBeInTheDocument();
  });

  it('renders nothing for a role on another resource', () => {
    vi.mocked(useUser).mockReturnValue(managerOn('resource', 'other-resource'));
    renderDropdown();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('does not unlock the resource project dropdown for a resource role', () => {
    vi.mocked(useUser).mockReturnValue(managerOn('resource', 'resource-uuid'));
    renderDropdown('resource_project', 'rp-uuid');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
