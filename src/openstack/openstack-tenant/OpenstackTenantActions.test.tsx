import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceResourcesOfferingForSubresourcesList,
  marketplaceResourcesOfferingRetrieve,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { inActionsMenu, renderWithProviders } from '@/test/harness';
import * as workspaceHooks from '@/workspace/hooks';

import { OpenstackTenantActions } from './OpenstackTenantActions';

vi.mock('@/features/connect', () => ({
  // This one hides ordering from everyone but staff.
  isFeatureVisible: (key: string) =>
    key !== 'marketplace.hide_marketplace_from_end_users',
}));

ENV.plugins.WALDUR_CORE.ONLY_STAFF_MANAGES_SERVICES = false;
ENV.plugins.WALDUR_OPENSTACK = { TENANT_CREDENTIALS_VISIBLE: true } as any;

const mockMarketplaceResource = {
  uuid: 'test-market-uuid',
  state: 'OK',
  customer_uuid: 'customer-uuid',
  name: 'Test Market Resource',
  provider_uuid: 'offering-uuid',
};
const mockResource = {
  uuid: 'test-scope-uuid',
  state: 'OK',
  marketplace_resource_uuid: 'test-market-uuid',
  customer_uuid: 'customer-uuid',
  provider_uuid: 'offering-uuid',
  name: 'Test Resource',
  offering_type: 'OpenStack.Tenant',
  backend_id: 'tenant-backend-id',
  quotas: [],
};

const renderComponent = (userOverrides = {}) => {
  vi.mocked(workspaceHooks.useUser).mockReturnValue({
    is_staff: true,
    permissions: [],
    ...userOverrides,
  } as any);
  return renderWithProviders(
    inActionsMenu(
      <OpenstackTenantActions
        marketplaceResource={mockMarketplaceResource}
        resource={mockResource}
        refetch={vi.fn()}
      />,
    ),
  );
};

// Rows are queried by role="menuitem", not role="button": an action row is a
// Radix menu item now, which is the accurate role for a row inside a menu.
describe('OpenstackTenantActions', () => {
  const originalRoles = ENV.roles;
  afterEach(() => {
    ENV.roles = originalRoles;
  });

  it('renders action groups with correct titles for staff user', () => {
    renderComponent();

    expect(
      screen.queryAllByRole('menuitem').map((element) => element.textContent),
    ).toEqual([
      'Edit',
      'Replicate',
      'Synchronize',
      'Change limits',
      'Show usage',
      'Report usage',
      'Set backend ID',
      'Submit report',
      'Set termination date',
      'Set as erred',
      'Change quotas',
      'Move',
      'Unlink',
      'Mark as ERRED',
      'Mark as OK',
      'Terminate',
    ]);
  });

  it('hides Change quotas action for a non-privileged user', () => {
    // Non-staff user with no permissions on the provider organization
    renderComponent({ is_staff: false, permissions: [] });

    const buttonLabels = screen
      .queryAllByRole('menuitem')
      .map((el) => el.textContent);
    expect(buttonLabels).not.toContain('Change quotas');
  });

  it('creates a VM or a volume in the tenant', async () => {
    vi.mocked(
      marketplaceResourcesOfferingForSubresourcesList,
    ).mockResolvedValue({
      data: [
        { uuid: 'vm-offering', type: 'OpenStack.Instance' },
        { uuid: 'volume-offering', type: 'OpenStack.Volume' },
      ],
    } as any);
    renderComponent();

    expect(await screen.findByText('Create VM')).toBeInTheDocument();
    expect(screen.getByText('Create volume')).toBeInTheDocument();
    expect(
      marketplaceResourcesOfferingForSubresourcesList,
    ).toHaveBeenCalledWith({ path: { uuid: 'test-market-uuid' } });
  });

  it.each([
    ['offers', [PermissionEnum.CREATE_ORDER], 1],
    ['hides', [], 0],
  ])(
    '%s creating a VM by the permission to order',
    async (_, permissions, count) => {
      vi.mocked(
        marketplaceResourcesOfferingForSubresourcesList,
      ).mockResolvedValue({
        data: [{ uuid: 'vm-offering', type: 'OpenStack.Instance' }],
      } as any);
      ENV.roles = [
        ...originalRoles,
        { name: 'member', permissions },
      ] as typeof ENV.roles;
      renderComponent({
        is_staff: false,
        permissions: [
          {
            scope_type: 'customer',
            scope_uuid: 'customer-uuid',
            role_name: 'member',
          },
        ],
      });

      // Let the query deliver its data, or the action is hidden either way.
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(screen.queryAllByText('Create VM')).toHaveLength(count);
    },
  );

  it('offers an end date change request to a user who cannot set the date', async () => {
    vi.mocked(marketplaceResourcesOfferingRetrieve).mockResolvedValue({
      data: {
        plugin_options: { enable_resource_end_date_change_requests: true },
        components: [],
      },
    } as any);
    // Asking is a permission of its own: a role that may ask, not set.
    ENV.roles = [
      ...originalRoles,
      {
        name: 'requester',
        permissions: [PermissionEnum.REQUEST_RESOURCE_END_DATE_CHANGE],
      },
    ] as typeof ENV.roles;

    renderComponent({
      is_staff: false,
      permissions: [
        {
          scope_type: 'customer',
          scope_uuid: 'customer-uuid',
          role_name: 'requester',
        },
      ],
    });

    expect(
      await screen.findByText('Request end date change'),
    ).toBeInTheDocument();
  });
});
