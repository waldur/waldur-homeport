import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openstackDnsZonesUnshare } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { UnshareDnsZoneDialog } from './UnshareDnsZoneDialog';

const zone = {
  uuid: 'zone-uuid',
  name: 'apps.example.org.',
  shares: [
    {
      uuid: 'share-known',
      target_project_id: 'p-known',
      target_tenant_uuid: 'tenant-uuid',
      target_tenant_name: 'staging',
    },
    {
      uuid: 'share-outside',
      target_project_id: 'p-outside-waldur',
      target_tenant_uuid: null,
      target_tenant_name: null,
    },
  ],
};

describe('UnshareDnsZoneDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('removes a share with a project Waldur does not know', async () => {
    const user = userEvent.setup();
    vi.mocked(openstackDnsZonesUnshare).mockResolvedValue({ data: {} } as any);
    renderWithProviders(
      <UnshareDnsZoneDialog
        resolve={{ resource: zone as any, refetch: vi.fn() }}
      />,
    );

    await user.click(screen.getByLabelText(/Shared with/i));
    expect(await screen.findByText('staging')).toBeInTheDocument();
    await user.click(await screen.findByText(/p-outside-waldur/));
    await user.click(screen.getByRole('button', { name: 'Unshare' }));

    await waitFor(() =>
      expect(openstackDnsZonesUnshare).toHaveBeenCalledWith({
        path: { uuid: 'zone-uuid' },
        body: { share: 'share-outside' },
      }),
    );
  });
});
