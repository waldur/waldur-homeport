import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import {
  ProviderRequestedOffering,
  proposalRequestedOfferingsAccept,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { AcceptOfferingRequestDialog } from './AcceptOfferingRequestDialog';

const row = {
  uuid: 'request-1',
  state: 'requested',
  offering_name: 'HPC cluster',
  call_name: 'Spring call',
  plan: 'plan-url',
  plan_details: { name: 'Academic plan' },
  components: [
    {
      type: 'gpu_hours',
      name: 'GPU hours',
      measured_unit: 'hours',
      limit_period: 'month',
    },
  ],
  component_rules: [
    {
      component_type: 'gpu_hours',
      measured_unit: 'hours',
      limit_period: 'month',
      min_per_proposal: 1_000,
      max_per_proposal: 50_000,
      default_amount: 5_000,
      is_fixed: false,
    },
  ],
  pools: [{ component_type: 'gpu_hours', round_name: '', offered_total: 2e6 }],
  team_steps_count: 2,
  offering_managers_count: 0,
} as unknown as ProviderRequestedOffering;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <Provider store={createTablesStore()}>{children}</Provider>
  </QueryClientProvider>
);

describe('AcceptOfferingRequestDialog', () => {
  it('sets out the plan, what a proposal may ask and what the call awards', async () => {
    render(<AcceptOfferingRequestDialog resolve={{ row }} />, { wrapper });
    expect(screen.getByText('Academic plan')).toBeTruthy();
    expect(await screen.findByText('50K hours')).toBeTruthy();
    expect(screen.getAllByText('hours per month').length).toBeGreaterThan(0);
    expect(await screen.findByText('Whole call')).toBeTruthy();
    expect(screen.getByText('2M hours')).toBeTruthy();
  });

  it('warns when the call needs the offering’s managers and it has none', () => {
    render(<AcceptOfferingRequestDialog resolve={{ row }} />, { wrapper });
    expect(
      screen.getByText('The call needs this offering’s managers'),
    ).toBeTruthy();
  });

  it('does not warn once the offering has a manager', () => {
    render(
      <AcceptOfferingRequestDialog
        resolve={{ row: { ...row, offering_managers_count: 1 } }}
      />,
      { wrapper },
    );
    expect(
      screen.queryByText('The call needs this offering’s managers'),
    ).toBeNull();
  });

  it('accepts the request and refreshes what the caller asked for', async () => {
    const acceptMock = vi.mocked(proposalRequestedOfferingsAccept);
    acceptMock.mockResolvedValue({ data: {} } as any);
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const refetch = vi.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <Provider store={createTablesStore()}>
          <AcceptOfferingRequestDialog
            resolve={{
              row,
              refetch,
              invalidateQueries: [{ queryKey: ['provider-calls'] }],
            }}
          />
        </Provider>
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(acceptMock).toHaveBeenCalledWith({ path: { uuid: 'request-1' } });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['provider-calls'] });
  });
});
