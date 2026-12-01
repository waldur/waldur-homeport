import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceProviderOfferingsUpdatePartitionPartialUpdate } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { OfferingPartitionFormDialog } from './OfferingPartitionFormDialog';

const partition = {
  uuid: 'partition-uuid',
  partition_name: 'small',
  cpu_arch: 'x86_64/amd/zen3',
  gpu_arch: 'nvidia/cc90',
  max_nodes: 4,
};

describe('OfferingPartitionFormDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      marketplaceProviderOfferingsUpdatePartitionPartialUpdate,
    ).mockResolvedValue({} as any);
  });

  it('sends a blank string when GPU architecture is cleared', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <OfferingPartitionFormDialog
        resolve={{
          partition: partition as any,
          offering: { uuid: 'offering-uuid' },
          refetch: vi.fn(),
        }}
      />,
    );

    await user.clear(
      screen.getByLabelText('GPU architecture (e.g., nvidia/cc90)'),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // React Final Form parses "" to undefined, which JSON.stringify drops, so
    // a partial update used to omit gpu_arch and keep the old value.
    await waitFor(() => {
      expect(
        marketplaceProviderOfferingsUpdatePartitionPartialUpdate,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            partition_uuid: 'partition-uuid',
            gpu_arch: '',
          }),
        }),
      );
    });
  });

  it('sends null when a number limit is cleared', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <OfferingPartitionFormDialog
        resolve={{
          partition: partition as any,
          offering: { uuid: 'offering-uuid' },
          refetch: vi.fn(),
        }}
      />,
    );

    await user.clear(screen.getByLabelText('Maximum nodes per job'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(
        marketplaceProviderOfferingsUpdatePartitionPartialUpdate,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            max_nodes: null,
          }),
        }),
      );
    });
  });
});
