import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openstackDnsZonesPartialUpdate } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { EditDnsZoneDialog } from './EditDnsZoneDialog';

const zone = {
  uuid: 'zone-uuid',
  name: 'apps.example.org.',
  email: 'hostmaster@example.org',
  ttl: 3600,
  description: '',
};

describe('EditDnsZoneDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not accept a cleared TTL, which Designate cannot store', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <EditDnsZoneDialog
        resolve={{ resource: zone as any, refetch: vi.fn() }}
      />,
    );

    await user.clear(screen.getByLabelText(/Default TTL/i));
    await user.click(
      screen.getByRole('button', { name: /Update|Submit|Save/i }),
    );

    await waitFor(() =>
      expect(screen.getByLabelText(/Default TTL/i)).toBeInTheDocument(),
    );
    expect(openstackDnsZonesPartialUpdate).not.toHaveBeenCalled();
  });

  it('saves a zone whose TTL is 0', async () => {
    vi.mocked(openstackDnsZonesPartialUpdate).mockResolvedValue({} as any);
    const user = userEvent.setup();
    renderWithProviders(
      <EditDnsZoneDialog
        resolve={{ resource: { ...zone, ttl: 0 } as any, refetch: vi.fn() }}
      />,
    );

    const email = screen.getByLabelText(/Contact email/i);
    await user.clear(email);
    await user.type(email, 'dns@example.org');
    await user.click(
      screen.getByRole('button', { name: /Update|Submit|Save/i }),
    );

    await waitFor(() =>
      expect(openstackDnsZonesPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'zone-uuid' },
        body: expect.objectContaining({ email: 'dns@example.org', ttl: 0 }),
      }),
    );
  });
});
