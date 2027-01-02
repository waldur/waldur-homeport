import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openstackTenantsCreateDnsZone } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { CreateDnsZoneDialog } from './CreateDnsZoneDialog';

const tenant = { uuid: 'tenant-uuid', name: 'apps-tenant', url: 'tenant-url' };

const renderDialog = (refetch = vi.fn()) =>
  renderWithProviders(
    <CreateDnsZoneDialog resolve={{ resource: tenant as any, refetch }} />,
  );

describe('CreateDnsZoneDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the zone fields', () => {
    renderDialog();
    expect(screen.getByText('Create DNS zone')).toBeInTheDocument();
    expect(screen.getByLabelText('Domain name')).toBeInTheDocument();
    expect(screen.getByLabelText('Contact email')).toBeInTheDocument();
  });

  it('creates the zone under the tenant', async () => {
    const user = userEvent.setup();
    vi.mocked(openstackTenantsCreateDnsZone).mockResolvedValue({
      data: {},
    } as any);
    renderDialog();

    await user.type(screen.getByLabelText('Domain name'), 'apps.example.org');
    await user.type(
      screen.getByLabelText('Contact email'),
      'hostmaster@example.org',
    );
    const submit = screen.getByText('Create');
    await waitFor(() => expect(submit).not.toBeDisabled());
    await user.click(submit);

    await waitFor(() =>
      expect(openstackTenantsCreateDnsZone).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'tenant-uuid' },
          body: expect.objectContaining({
            name: 'apps.example.org',
            email: 'hostmaster@example.org',
            ttl: 3600,
          }),
        }),
      ),
    );
  });
});

describe('CreateDnsZoneDialog contact email', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('refuses a malformed address in the form', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Domain name'), 'apps.example.org');
    await user.type(screen.getByLabelText('Contact email'), 'hostmaster');
    await user.click(screen.getByText('Create'));

    expect(
      await screen.findByText('Invalid email address'),
    ).toBeInTheDocument();
    expect(openstackTenantsCreateDnsZone).not.toHaveBeenCalled();
  });
});
