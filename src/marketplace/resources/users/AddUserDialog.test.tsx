import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  customersUsersList,
  marketplaceOfferingRolesList,
  marketplaceResourceProjectsAddUser,
  usersList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { typeAndSelectOption } from '@/test/select';
import { mockListResponse } from '@/test/utils';
import { useUser } from '@/workspace/hooks';

import { AddUserDialog } from './AddUserDialog';

const resolve = {
  scope: 'resource' as const,
  scopeUuid: 'resource-uuid',
  projectUuid: 'project-uuid',
  customerUuid: 'customer-uuid',
  offering: { uuid: 'offering-uuid' },
  refetch: vi.fn(),
};

const users = [
  {
    uuid: 'user1-uuid',
    full_name: 'John Doe',
    username: 'john',
    email: 'john@example.com',
  },
];

const renderDialog = () =>
  renderWithProviders(<AddUserDialog resolve={resolve} />);

const openUserSelect = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('combobox', { name: 'User' }));
  return screen.findByText(/John Doe/);
};

describe('Resource AddUserDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(marketplaceOfferingRolesList).mockResolvedValue(
      mockListResponse([]),
    );
    vi.mocked(usersList).mockResolvedValue(mockListResponse(users));
    vi.mocked(customersUsersList).mockResolvedValue(mockListResponse(users));
  });

  it('offers project members to someone without an organization role', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'me',
      is_staff: false,
      permissions: [
        { scope_type: 'resource', scope_uuid: 'resource-uuid' },
      ] as any,
    } as any);
    const user = userEvent.setup();
    renderDialog();

    expect(
      screen.queryByLabelText('Show users outside organization'),
    ).not.toBeInTheDocument();
    await openUserSelect(user);

    expect(usersList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ project_uuid: 'project-uuid' }),
      }),
    );
    expect(customersUsersList).not.toHaveBeenCalled();
  });

  it("offers the organization's users to an organization role", async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'me',
      is_staff: false,
      permissions: [
        { scope_type: 'customer', scope_uuid: 'customer-uuid' },
      ] as any,
    } as any);
    const user = userEvent.setup();
    renderDialog();

    expect(
      screen.queryByLabelText('Show users outside organization'),
    ).not.toBeInTheDocument();
    await openUserSelect(user);

    expect(customersUsersList).toHaveBeenCalledWith(
      expect.objectContaining({ path: { customer_uuid: 'customer-uuid' } }),
    );
    expect(usersList).not.toHaveBeenCalled();
  });

  it('lets staff search all users once the switch is on', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'staff',
      is_staff: true,
      permissions: [],
    } as any);
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByLabelText('Show users outside organization'));
    vi.mocked(usersList).mockClear();
    await openUserSelect(user);

    await waitFor(() =>
      expect(usersList).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.not.objectContaining({
            project_uuid: expect.anything(),
          }),
        }),
      ),
    );
    expect(usersList).not.toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ project_uuid: 'project-uuid' }),
      }),
    );
    expect(customersUsersList).not.toHaveBeenCalled();
  });

  it('assigns a resource project role through the resource project endpoint', async () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'me',
      is_staff: false,
      permissions: [
        { scope_type: 'customer', scope_uuid: 'customer-uuid' },
      ] as any,
    } as any);
    vi.mocked(marketplaceOfferingRolesList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'rp-role-uuid',
          name: 'rp_member',
          content_type: 'resource_project',
        },
        { uuid: 'res-role-uuid', name: 'res_admin', content_type: 'resource' },
      ]),
    );
    vi.mocked(marketplaceResourceProjectsAddUser).mockResolvedValue({} as any);
    const user = userEvent.setup();
    renderWithProviders(
      <AddUserDialog
        resolve={{
          ...resolve,
          scope: 'resource_project',
          scopeUuid: 'rp-uuid',
        }}
      />,
    );

    await typeAndSelectOption(user, 'User', 'John', /John Doe/);
    // Only the roles defined for resource projects are offered.
    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    expect(
      await screen.findByRole('option', { name: 'rp_member' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: 'res_admin' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'rp_member' }));

    const submit = screen.getByRole('button', { name: 'Assign' });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await user.click(submit);

    await waitFor(() =>
      expect(marketplaceResourceProjectsAddUser).toHaveBeenCalledWith({
        path: { uuid: 'rp-uuid' },
        body: { user: 'user1-uuid', role: 'rp-role-uuid' },
      }),
    );
    expect(customersUsersList).toHaveBeenCalledWith(
      expect.objectContaining({ path: { customer_uuid: 'customer-uuid' } }),
    );
  });
});
