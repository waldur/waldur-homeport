import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemEnvironmentsDestroy,
  infosystemEnvironmentsPartialUpdate,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { InfosystemManage } from './InfosystemManage';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'e-Tax',
  description: 'Tax filing',
  customer: 'org-1',
  customer_name: 'Tax Board',
  project: null,
  external_ref: '',
  state: 'active',
};

vi.mock('./useCurrentInfosystem', () => ({
  useCurrentInfosystem: () => ({ data: INFOSYSTEM }),
}));

const owner = (permissions: string[]) => {
  ENV.roles = [{ name: 'CUSTOMER.OWNER', permissions }] as any;
  vi.mocked(useUser).mockReturnValue({
    is_staff: false,
    permissions: [
      {
        role_name: 'CUSTOMER.OWNER',
        scope_type: 'customer',
        scope_uuid: 'org-1',
        customer_uuid: 'org-1',
      },
    ],
  } as any);
};

const openTab = (tab?: string) =>
  vi.mocked(useCurrentStateAndParams).mockReturnValue({
    state: { name: 'infosystem.manage' },
    params: { infosystem_uuid: 'is-1', tab },
  } as any);

describe('Infosystem Edit view', () => {
  let roles;
  beforeEach(() => {
    vi.clearAllMocks();
    roles = ENV.roles;
  });
  afterEach(() => {
    ENV.roles = roles;
    vi.mocked(useUser).mockReturnValue({} as any);
  });

  it('opens on the details', async () => {
    owner([PermissionEnum.UPDATE_INFOSYSTEM, PermissionEnum.DELETE_INFOSYSTEM]);
    openTab();
    renderWithProviders(<InfosystemManage />);
    expect(await screen.findByText('Details')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save changes' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Delete infosystem')).not.toBeInTheDocument();
  });

  it('saves an availability target as a decimal string', async () => {
    owner([PermissionEnum.UPDATE_INFOSYSTEM]);
    openTab();
    vi.mocked(infosystemEnvironmentsPartialUpdate).mockResolvedValue({} as any);
    renderWithProviders(<InfosystemManage />);
    const target = await screen.findByLabelText(/^Availability target/);
    await userEvent.type(target, '99.9');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(infosystemEnvironmentsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: {
          name: 'e-Tax',
          description: 'Tax filing',
          project: null,
          state: 'active',
          availability_target: '99.9',
        },
      }),
    );
  });

  it('deletes on the Remove tab, then goes back to the list', async () => {
    owner([PermissionEnum.UPDATE_INFOSYSTEM, PermissionEnum.DELETE_INFOSYSTEM]);
    openTab('remove');
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
    vi.mocked(infosystemEnvironmentsDestroy).mockResolvedValue({} as any);
    renderWithProviders(<InfosystemManage />);
    expect(await screen.findByText('Delete infosystem')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(infosystemEnvironmentsDestroy).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
      }),
    );
    await waitFor(() =>
      expect(useRouter().stateService.go).toHaveBeenCalledWith('infosystems'),
    );
  });

  it('has no Remove tab without the permission to delete', async () => {
    owner([PermissionEnum.UPDATE_INFOSYSTEM]);
    openTab('remove');
    renderWithProviders(<InfosystemManage />);
    // An unknown or hidden tab falls back to the first one.
    expect(await screen.findByText('Details')).toBeInTheDocument();
    expect(screen.queryByText('Delete infosystem')).not.toBeInTheDocument();
  });
});
