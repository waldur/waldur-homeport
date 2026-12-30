import { screen, waitFor } from '@testing-library/react';
import { Form } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceResourcesOfferingRetrieve,
  openstackTenantsRetrieve,
} from 'waldur-js-client';

import * as selectors from '@/marketplace/deploy/selectors';
import { renderWithProviders } from '@/test/harness';

import { getFlavorGpus } from './flavorGpus';
import { GpuPriceNotice } from './GpuPriceNotice';

const flavor = { name: 'gpu.b200.2', pci_aliases: { B200: 2 } };

const mockVpc = ({ enabled = true, price = '2.5', future = null } = {}) => {
  vi.mocked(openstackTenantsRetrieve).mockResolvedValue({
    data: {
      marketplace_resource_uuid: 'vpc',
      marketplace_plan_uuid: 'plan',
      marketplace_offering_plugin_options: { bill_flavor_gpus: enabled },
    },
  } as any);
  vi.mocked(marketplaceResourcesOfferingRetrieve).mockResolvedValue({
    data: {
      components: [
        { type: 'B200', name: 'NVIDIA B200 GPU', billing_type: 'usage' },
      ],
      plans: [
        {
          uuid: 'plan',
          prices: { B200: price },
          future_prices: { B200: future },
        },
      ],
    },
  } as any);
};

const renderNotice = (chosen: object = flavor) =>
  renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      initialValues={{ attributes: { flavor: chosen } }}
      render={() => (
        <GpuPriceNotice
          offering={{ scope_uuid: 'tenant', type: 'OpenStack.Instance' } as any}
        />
      )}
    />,
  );

describe('GpuPriceNotice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(selectors, 'useConcealOrderFormPrices').mockReturnValue(false);
  });

  it('shows what the GPUs of the flavor cost per hour', async () => {
    mockVpc();
    renderNotice();
    expect(await screen.findByText('2 × NVIDIA B200 GPU')).toBeInTheDocument();
    expect(screen.getByText(/5\.00 per hour$/)).toBeInTheDocument();
  });

  it('shows a price that starts next month', async () => {
    mockVpc({ price: '0', future: '2.5' });
    renderNotice();
    expect(
      await screen.findByText(/5\.00 per hour from .+/),
    ).toBeInTheDocument();
  });

  it('hides the amount when prices are hidden', async () => {
    vi.spyOn(selectors, 'useConcealOrderFormPrices').mockReturnValue(true);
    mockVpc();
    renderNotice();
    expect(await screen.findByText('2 × NVIDIA B200 GPU')).toBeInTheDocument();
    expect(screen.queryByText(/per hour$/)).toBeNull();
  });

  it('is absent when the VPC does not bill GPUs', async () => {
    mockVpc({ enabled: false });
    renderNotice();
    await waitFor(() => expect(openstackTenantsRetrieve).toHaveBeenCalled());
    expect(screen.queryByText(/B200/)).toBeNull();
    expect(marketplaceResourcesOfferingRetrieve).not.toHaveBeenCalled();
  });

  it('is absent for a flavor without GPUs', async () => {
    mockVpc();
    renderNotice({ name: 'm1.small', pci_aliases: {} });
    await waitFor(() =>
      expect(marketplaceResourcesOfferingRetrieve).toHaveBeenCalled(),
    );
    expect(screen.queryByText(/charged by the hour/)).toBeNull();
  });
});

describe('getFlavorGpus', () => {
  it('falls back to the alias without a component for it', () => {
    expect(getFlavorGpus(flavor, null)).toEqual([
      { type: 'B200', name: 'B200', count: 2, hourlyPrice: 0 },
    ]);
  });
});
