import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalOfferingDemandList } from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { ModalProvider } from 'waldur-ui';

import { DemandPage } from './DemandPage';

const listMock = vi.mocked(proposalOfferingDemandList);

const gpu = {
  type: 'gpu_hours',
  name: 'GPU hours',
  measured_unit: 'hours',
  limit_period: 'month',
  call_pool: { offered: 120_000, awarded: 20_000, remaining: 100_000 },
  round_pool: { offered: 50_000, awarded: 20_000, remaining: 30_000 },
};

const base = {
  offering_uuid: 'o1',
  offering_name: 'Booster partition',
  provider_uuid: 'provider-1',
  provider_name: 'South',
  requested_offering_uuid: 'ro1',
  call_uuid: 'c1',
  call_name: 'Extreme Scale',
  call_state: 'active',
  round_uuid: 'r1',
  round_name: 'Spring round',
  round_start_time: '2026-03-01T00:00:00Z',
  round_cutoff_time: '2026-04-01T00:00:00Z',
  round_status: 'ended',
};

// One round with all three groups: what each asks must stay its own.
const rows = [
  {
    ...base,
    state_group: 'pending',
    proposals_count: 4,
    components: [{ ...gpu, requested: 25_000, awarded: null }],
  },
  {
    ...base,
    state_group: 'accepted',
    proposals_count: 2,
    components: [{ ...gpu, requested: 30_000, awarded: 20_000 }],
  },
  {
    ...base,
    state_group: 'closed',
    proposals_count: 3,
    components: [{ ...gpu, requested: 90_000, awarded: null }],
  },
];

// What main.tsx and AppShell put around a page.
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    <Provider store={createTablesStore()}>
      <ModalProvider>{children}</ModalProvider>
    </Provider>
  </QueryClientProvider>
);

describe('DemandPage', () => {
  beforeEach(() => {
    listMock.mockReset();
    listMock.mockResolvedValue({ data: rows } as any);
  });

  it('counts pending, accepted and closed proposals apart', async () => {
    render(<DemandPage provider={{ uuid: 'provider-1' } as any} />, {
      wrapper,
    });
    expect(await screen.findByText('Spring round')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(listMock).toHaveBeenCalledWith({
      query: { provider_uuid: 'provider-1' },
    });
  });

  it('opens a round to its amounts per component, with units and pools', async () => {
    render(<DemandPage provider={{ uuid: 'provider-1' } as any} />, {
      wrapper,
    });
    await screen.findByText('Spring round');
    await userEvent.click(screen.getByTestId('row-expander'));
    expect(await screen.findByText('30K of 50K left')).toBeTruthy();
    expect(screen.getByText('GPU hours')).toBeTruthy();
    // The unit carries its period.
    expect(screen.getByText('(hours per month)')).toBeTruthy();
    // Pending and accepted asks apart, closed left out; the award; the pools.
    expect(screen.getByText('25K')).toBeTruthy();
    expect(screen.getByText('30K')).toBeTruthy();
    expect(screen.getByText('20K')).toBeTruthy();
    expect(screen.queryByText('90K')).toBeNull();
    expect(screen.getByText('100K of 120K left')).toBeTruthy();
  });
});
