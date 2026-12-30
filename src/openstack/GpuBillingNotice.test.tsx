import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceOpenstackOfferingPciAliasesRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { getGpuBillingGaps } from './gpuBillingGaps';
import { GpuBillingNotice } from './GpuBillingNotice';

const models = ['B200', 'L40S'];
const usage = (type: string) => ({ type, billing_type: 'usage' as const });
const plan = (name: string, overrides = {}) =>
  ({
    name,
    archived: false,
    resources_count: 1,
    prices: { B200: '5', L40S: '2' },
    future_prices: {},
    ...overrides,
  }) as any;

describe('getGpuBillingGaps', () => {
  const both = [usage('B200'), usage('L40S')];

  it('finds nothing when each model has a component and a price', () => {
    expect(getGpuBillingGaps(models, both, [plan('VPC')])).toEqual([]);
  });

  it('names a model without a component', () => {
    expect(getGpuBillingGaps(models, [usage('L40S')], [plan('VPC')])).toEqual([
      { model: 'B200', problem: 'no-component' },
    ]);
  });

  it('matches the alias exactly, as billing does', () => {
    const components = [usage('b200'), usage('L40S')];
    expect(getGpuBillingGaps(models, components, [plan('VPC')])).toEqual([
      { model: 'B200', problem: 'no-component' },
    ]);
  });

  it('names a component that is not usage-based', () => {
    const components = [
      { type: 'B200', billing_type: 'limit' as const },
      usage('L40S'),
    ];
    expect(getGpuBillingGaps(models, components, [plan('VPC')])).toEqual([
      { model: 'B200', problem: 'not-usage-based' },
    ]);
  });

  it('names every plan without a price, archived ones in use included', () => {
    const free = { prices: { B200: '5', L40S: '0' } };
    const plans = [
      plan('Priced'),
      plan('Free', free),
      plan('Archived in use', { ...free, archived: true }),
      plan('Archived unused', { ...free, archived: true, resources_count: 0 }),
    ];
    expect(getGpuBillingGaps(models, both, plans)).toEqual([
      {
        model: 'L40S',
        problem: 'no-price',
        plans: ['Free', 'Archived in use'],
      },
    ]);
  });

  it('goes by the price scheduled for next month', () => {
    const added = plan('Added', {
      prices: { B200: '5', L40S: '0' },
      future_prices: { B200: null, L40S: '2' },
    });
    const removed = plan('Removed', { future_prices: { B200: '0' } });
    expect(getGpuBillingGaps(models, both, [added, removed])).toEqual([
      { model: 'B200', problem: 'no-price', plans: ['Removed'] },
    ]);
  });
});

describe('GpuBillingNotice', () => {
  const offering = (enabled: boolean) =>
    ({
      type: 'OpenStack.Tenant',
      uuid: 'offering',
      plugin_options: { bill_flavor_gpus: enabled },
      components: [usage('B200')],
      plans: [plan('VPC', { prices: { B200: '0' } })],
    }) as any;

  beforeEach(() => {
    vi.mocked(marketplaceOpenstackOfferingPciAliasesRetrieve)
      .mockReset()
      .mockResolvedValue({ data: { pci_aliases: models } } as any);
  });

  it('says what is missing for each model', async () => {
    renderWithProviders(<GpuBillingNotice offering={offering(true)} />);
    expect(
      await screen.findByText('Some GPUs are not charged for'),
    ).toBeInTheDocument();
    expect(screen.getByText('B200 has no price on: VPC.')).toBeInTheDocument();
    expect(screen.getByText(/^L40S has no component\./)).toBeInTheDocument();
  });

  it('uses the plans it is given over those of the offering', async () => {
    renderWithProviders(
      <GpuBillingNotice offering={offering(true)} plans={[plan('VPC')]} />,
    );
    expect(await screen.findByText(/^L40S/)).toBeInTheDocument();
    expect(screen.queryByText(/^B200/)).toBeNull();
  });

  it('is absent, and loads nothing, when GPUs are not billed', async () => {
    renderWithProviders(<GpuBillingNotice offering={offering(false)} />);
    await waitFor(() =>
      expect(
        marketplaceOpenstackOfferingPciAliasesRetrieve,
      ).not.toHaveBeenCalled(),
    );
    expect(screen.queryByText(/not charged/)).toBeNull();
  });
});
