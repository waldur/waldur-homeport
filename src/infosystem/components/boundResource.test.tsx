import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceResourcesRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import {
  BoundResourceField,
  BoundResourceName,
  formatResourceLimits,
} from './boundResource';

// The link itself is the router's; what matters is whether there is one.
vi.mock('@/resource/ResourceLink', () => ({
  ResourceLink: ({ uuid, label }: { uuid: string; label: string }) => (
    <a href={`/resource-details/${uuid}/`}>{label}</a>
  ),
}));

describe('formatResourceLimits', () => {
  it('names each limit and states its unit', () => {
    expect(
      formatResourceLimits({ cores: 4 }, 'Marketplace.Basic', [
        { type: 'cores', name: 'CPU cores', measured_unit: 'cores' },
      ]),
    ).toEqual(['CPU cores: 4 cores']);
  });

  it('falls back to the key when the offering names no component', () => {
    expect(formatResourceLimits({ gpu_hours: 2 }, undefined, [])).toEqual([
      'Gpu hours: 2',
    ]);
  });

  it('is empty without limits', () => {
    expect(formatResourceLimits(null, undefined, [])).toEqual([]);
  });
});

describe('bound resource cells', () => {
  beforeEach(() => vi.clearAllMocks());

  it('links a resource that exists and shows its details', async () => {
    vi.mocked(marketplaceResourcesRetrieve).mockResolvedValue({
      data: {
        uuid: 'r1',
        name: 'db-1',
        offering_name: 'VMs',
        plan_name: 'Small',
        state: 'OK',
      },
    } as any);
    renderWithProviders(
      <>
        <BoundResourceName uuid="r1" name="db-1" />
        <span>
          <BoundResourceField uuid="r1" field="offering" />
        </span>
        <span>
          <BoundResourceField uuid="r1" field="plan" />
        </span>
      </>,
    );
    expect(await screen.findByText('VMs')).toBeInTheDocument();
    expect(screen.getByText('Small')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'db-1' })).toHaveAttribute(
      'href',
      '/resource-details/r1/',
    );
    expect(marketplaceResourcesRetrieve).toHaveBeenCalledTimes(1);
  });

  it('says a resource that is gone was deleted, without a link', async () => {
    vi.mocked(marketplaceResourcesRetrieve).mockRejectedValue({
      status: 404,
      detail: 'Not found.',
    });
    renderWithProviders(<BoundResourceName uuid="r2" name="old-db" />);
    expect(await screen.findByText('(deleted)')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('link')).not.toBeInTheDocument(),
    );
    expect(screen.getByText(/old-db/)).toBeInTheDocument();
  });
});
