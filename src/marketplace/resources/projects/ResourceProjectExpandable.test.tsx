import { cleanup, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userInvitationsCount } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ResourceProjectExpandable } from './ResourceProjectExpandable';

const tableProps = vi.hoisted(() => ({ current: null as any }));

// Capture the row actions the members table gets, and render them on their
// own: the question is who may act on a member, not how the table draws it.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({
    rows: [],
    fetch: vi.fn(),
    pagination: { resultCount: 1 },
  }),
}));
// The scope URL needs a configured API client; its value does not matter here.
vi.mock('@/core/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/core/api')>()),
  fixURL: (path: string) => path,
}));
// The invitations tab is not under test.
vi.mock('./ResourceUserInvitationsList', () => ({
  ResourceUserInvitationsList: () => null,
}));
vi.mock('@/table/Table', () => ({
  default: (props: any) => {
    tableProps.current = props;
    return null;
  },
}));

const resource = {
  uuid: 'resource-uuid',
  project_uuid: 'project-uuid',
  customer_uuid: 'customer-uuid',
};

const memberRow = {
  uuid: 'grant-uuid',
  user_uuid: 'member-uuid',
  user_full_name: 'Jane Roe',
  user_username: 'jane',
  role_name: 'rp_member',
  role_uuid: 'role-uuid',
  expiration_time: null,
};

const roleOn = (
  scope_type: string,
  scope_uuid: string,
  uuid = 'viewer-uuid',
  role_name = 'SCOPE.MANAGER',
) =>
  ({
    uuid,
    is_staff: false,
    permissions: [{ scope_type, scope_uuid, role_name }],
  }) as any;

const renderMemberActions = (viewer) => {
  vi.mocked(useUser).mockReturnValue(viewer);
  renderWithProviders(
    <ResourceProjectExpandable
      row={{ uuid: 'rp-uuid', name: 'Lab' } as any}
      resource={resource}
      offering={{ uuid: 'offering-uuid' }}
    />,
  );
  const actions = tableProps.current.rowActions({ row: memberRow });
  // The header has an Actions menu of its own; leave only the row's.
  cleanup();
  if (actions) renderWithProviders(actions);
  return actions;
};

describe('ResourceProjectExpandable member row actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tableProps.current = null;
    vi.mocked(userInvitationsCount).mockResolvedValue({
      headers: new Headers({ 'x-result-count': '0' }),
    } as any);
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

  it('are shown to a project manager', () => {
    renderMemberActions(roleOn('project', 'project-uuid'));
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });

  it('are hidden from a member without the team permission', () => {
    expect(
      renderMemberActions(
        roleOn('project', 'project-uuid', 'viewer-uuid', 'SCOPE.MEMBER'),
      ),
    ).toBeNull();
  });

  it('are hidden on the own row of a manager below the organization', () => {
    expect(
      renderMemberActions(roleOn('project', 'project-uuid', 'member-uuid')),
    ).toBeNull();
  });
});
