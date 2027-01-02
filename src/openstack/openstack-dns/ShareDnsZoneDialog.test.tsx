import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openstackTenantsList } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ShareDnsZoneDialog } from './ShareDnsZoneDialog';

const zone = {
  uuid: 'zone-uuid',
  name: 'apps.example.org.',
  tenant_uuid: 'own',
  service_settings_uuid: 'cloud',
  shares: [{ uuid: 's1', target_tenant_uuid: 'shared' }],
};

describe('ShareDnsZoneDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('offers only tenants the zone can be shared with', async () => {
    const user = userEvent.setup();
    vi.mocked(openstackTenantsList).mockResolvedValue({
      data: [
        { uuid: 'own', name: 'own-tenant', url: 'u1' },
        { uuid: 'shared', name: 'shared-tenant', url: 'u2' },
        { uuid: 'other', name: 'other-tenant', url: 'u3' },
      ],
      response: { headers: new Headers({ 'x-result-count': '3' }) },
    } as any);
    renderWithProviders(
      <ShareDnsZoneDialog
        resolve={{ resource: zone as any, refetch: vi.fn() } as any}
      />,
    );

    await user.click(screen.getByLabelText(/Tenant/i));

    expect(await screen.findByText('other-tenant')).toBeInTheDocument();
    expect(screen.queryByText('own-tenant')).not.toBeInTheDocument();
    expect(screen.queryByText('shared-tenant')).not.toBeInTheDocument();
  });
});
