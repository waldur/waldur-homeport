import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemEnvironmentsDeleteUser,
  infosystemEnvironmentsListUsersList,
  rolesList,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';
import { useUser } from '@/workspace/hooks';

import { InfosystemTeam } from './InfosystemTeam';
import { AssignInfosystemUserDialog } from './InfosystemTeamDialogs';

const INFOSYSTEM = {
  uuid: 'is-1',
  url: 'https://example.com/api/infosystems/is-1/',
  name: 'Lab three-tier',
  customer: 'org-1',
} as any;

const MEMBER = {
  uuid: 'ur-1',
  user_uuid: 'u-1',
  user_username: 'member',
  user_full_name: 'Project Member',
  user_email: 'member@example.com',
  role_name: 'INFOSYSTEM.VIEWER',
  role_uuid: 'r-viewer',
  expiration_time: null,
};

const asUser = (
  role: string,
  scope_type: string,
  scope_uuid: string,
  uuid = 'u-me',
) =>
  vi.mocked(useUser).mockReturnValue({
    uuid,
    is_staff: false,
    permissions: [
      { role_name: role, scope_type, scope_uuid, customer_uuid: 'org-1' },
    ],
  } as any);

describe('Infosystem team', () => {
  let roles;
  beforeEach(() => {
    vi.clearAllMocks();
    roles = ENV.roles;
    ENV.roles = [
      {
        name: 'INFOSYSTEM.MANAGER',
        permissions: [
          PermissionEnum.CREATE_INFOSYSTEM_PERMISSION,
          PermissionEnum.UPDATE_INFOSYSTEM_PERMISSION,
          PermissionEnum.DELETE_INFOSYSTEM_PERMISSION,
        ],
      },
      { name: 'INFOSYSTEM.VIEWER', permissions: [] },
      {
        name: 'CUSTOMER.OWNER',
        permissions: [
          PermissionEnum.UPDATE_INFOSYSTEM_PERMISSION,
          PermissionEnum.DELETE_INFOSYSTEM_PERMISSION,
        ],
      },
    ] as any;
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'infosystem.manage' },
      params: { infosystem_uuid: 'is-1', tab: 'team' },
    } as any);
    vi.mocked(infosystemEnvironmentsListUsersList).mockResolvedValue(
      mockListResponse([MEMBER]),
    );
    vi.mocked(rolesList).mockResolvedValue(mockListResponse([]));
  });
  afterEach(() => {
    ENV.roles = roles;
    vi.mocked(useUser).mockReturnValue({} as any);
  });

  const renderTeam = () =>
    renderWithProviders(
      <Provider store={store}>
        <InfosystemTeam infosystem={INFOSYSTEM} />
      </Provider>,
    );

  it("lists the infosystem's members, and lets a manager of it revoke one", async () => {
    asUser('INFOSYSTEM.MANAGER', 'infosystem', 'is-1');
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
    vi.mocked(infosystemEnvironmentsDeleteUser).mockResolvedValue({} as any);
    renderTeam();
    expect(await screen.findByText('Project Member')).toBeInTheDocument();
    expect(infosystemEnvironmentsListUsersList).toHaveBeenCalledWith(
      expect.objectContaining({ path: { uuid: 'is-1' } }),
    );
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Actions' })[1] ??
        screen.getAllByRole('button', { name: 'Actions' })[0],
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Revoke' }),
    );
    await waitFor(() =>
      expect(infosystemEnvironmentsDeleteUser).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: { user: 'u-1', role: 'INFOSYSTEM.VIEWER' },
      }),
    );
  });

  it('gives a viewer no way to change the team', async () => {
    asUser('INFOSYSTEM.VIEWER', 'infosystem', 'is-1');
    renderTeam();
    expect(await screen.findByText('Project Member')).toBeInTheDocument();
    // No row menu at all, so nothing to open that could hold Revoke.
    expect(
      within(screen.getByRole('table')).queryByRole('button', {
        name: 'Actions',
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add' }),
    ).not.toBeInTheDocument();
  });

  it('keeps a manager from changing their own role in the infosystem', async () => {
    asUser('INFOSYSTEM.MANAGER', 'infosystem', 'is-1', 'u-1');
    renderTeam();
    await screen.findByText('Project Member');
    await userEvent.click(
      within(screen.getByRole('table')).getByRole('button', {
        name: 'Actions',
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Revoke' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('menuitem', { name: 'Update expiration' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('lets an owner of the organization change their own role', async () => {
    asUser('CUSTOMER.OWNER', 'customer', 'org-1', 'u-1');
    renderTeam();
    await screen.findByText('Project Member');
    await userEvent.click(
      within(screen.getByRole('table')).getByRole('button', {
        name: 'Actions',
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Revoke' }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps Invite closed until the roles it offers have loaded', async () => {
    asUser('INFOSYSTEM.MANAGER', 'infosystem', 'is-1');
    vi.mocked(rolesList).mockReturnValue(new Promise(() => undefined) as any);
    renderTeam();
    await userEvent.click(await screen.findByRole('button', { name: 'Add' }));
    expect(
      await screen.findByRole('menuitem', { name: 'Invite' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('offers the roles of the infosystem scope', async () => {
    vi.mocked(rolesList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'r-dr',
          name: 'INFOSYSTEM.DR_SERVICE',
          description: 'DR service',
        },
        {
          uuid: 'r-viewer',
          name: 'INFOSYSTEM.VIEWER',
          description: 'Infosystem viewer',
        },
      ]),
    );
    renderWithProviders(
      <AssignInfosystemUserDialog
        resolve={{ infosystem: INFOSYSTEM, refetch: vi.fn() }}
      />,
    );
    await waitFor(() =>
      expect(rolesList).toHaveBeenCalledWith({
        query: expect.objectContaining({
          content_type: 'infosystem',
          available_for_customer: 'org-1',
        }),
      }),
    );
  });
});
