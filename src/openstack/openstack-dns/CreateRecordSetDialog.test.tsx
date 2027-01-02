import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openstackDnsZonesCreateRecordset } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { CreateRecordSetDialog } from './CreateRecordSetDialog';

const zone = { uuid: 'zone-uuid', name: 'apps.example.org.' };

const renderDialog = () =>
  renderWithProviders(
    <CreateRecordSetDialog resolve={{ resource: zone as any }} />,
  );

describe('CreateRecordSetDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('names the zone', () => {
    renderDialog();
    expect(screen.getByText(/apps\.example\.org\./)).toBeInTheDocument();
  });

  it('sends one record per line', async () => {
    const user = userEvent.setup();
    vi.mocked(openstackDnsZonesCreateRecordset).mockResolvedValue({
      data: {},
    } as any);
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'www');
    await user.type(
      screen.getByLabelText('Records'),
      '192.0.2.10{enter}{enter}192.0.2.11',
    );
    const submit = screen.getByText('Create');
    await waitFor(() => expect(submit).not.toBeDisabled());
    await user.click(submit);

    await waitFor(() =>
      expect(openstackDnsZonesCreateRecordset).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'zone-uuid' },
          body: expect.objectContaining({
            name: 'www',
            record_type: 'A',
            records: ['192.0.2.10', '192.0.2.11'],
          }),
        }),
      ),
    );
  });
});
