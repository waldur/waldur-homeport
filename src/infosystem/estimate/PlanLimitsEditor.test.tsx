import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplacePublicOfferingsRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { PlanLimitsEditor } from './PlanLimitsEditor';

const cores = {
  type: 'cores',
  name: 'Cores',
  measured_unit: 'cores',
  billing_type: 'limit',
  limit_period: 'month',
  min_value: 1,
  max_value: 64,
  default_limit: 2,
};

const plan = {
  uuid: 'plan-1',
  url: 'https://example.com/plans/plan-1/',
  name: 'Small',
  prices: { cores: '3' },
  quotas: {},
  components: [{ ...cores, price: '3', amount: 0 }],
};

const offering = {
  uuid: 'offering-1',
  type: 'Marketplace.Basic',
  name: 'VMs',
  components: [cores],
  plans: [plan],
};

describe('PlanLimitsEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(marketplacePublicOfferingsRetrieve).mockResolvedValue({
      data: offering,
    } as any);
  });

  it('starts from the resource limits and reports edits', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <PlanLimitsEditor
        offeringUuid="offering-1"
        planUuid="plan-1"
        initialLimits={{ cores: 4 }}
        onChange={onChange}
        fallback={<span>fallback</span>}
      />,
    );
    const field = await screen.findByRole('spinbutton');
    expect(field).toHaveValue(4);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ cores: 4 }));

    await userEvent.tripleClick(field);
    await userEvent.paste('8');
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ cores: 8 }),
    );
  });

  // The estimate prices the scenario as the invoice does; the editor's own
  // 30-day sums would disagree with it, so only the unit price shows.
  it('shows the unit price but none of its own totals', async () => {
    renderWithProviders(
      <PlanLimitsEditor
        offeringUuid="offering-1"
        planUuid="plan-1"
        initialLimits={{ cores: 4 }}
        onChange={vi.fn()}
        fallback={<span>fallback</span>}
      />,
    );
    await screen.findByRole('spinbutton');
    expect(screen.getByText(/Cost: .* per cores/)).toBeInTheDocument();
    expect(screen.queryByText(/Total/)).not.toBeInTheDocument();
  });

  it('starts an addition from the plan defaults', async () => {
    renderWithProviders(
      <PlanLimitsEditor
        offeringUuid="offering-1"
        planUuid="plan-1"
        onChange={vi.fn()}
        fallback={<span>fallback</span>}
      />,
    );
    expect(await screen.findByRole('spinbutton')).toHaveValue(2);
  });

  it('falls back when the plan is not offered', async () => {
    renderWithProviders(
      <PlanLimitsEditor
        offeringUuid="offering-1"
        planUuid="gone"
        onChange={vi.fn()}
        fallback={<span>fallback</span>}
      />,
    );
    expect(await screen.findByText('fallback')).toBeInTheDocument();
  });
});
