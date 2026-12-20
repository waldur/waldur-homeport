import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { FC, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplacePublicOfferingsRetrieve } from 'waldur-js-client';

import { getAwardColumns } from './AwardsPage';

const offeringMock = vi.mocked(marketplacePublicOfferingsRetrieve);

const order = {
  uuid: 'order-1',
  offering_uuid: 'offering-1',
  offering_name: 'HPC cluster',
  award: {
    proposal_uuid: 'proposal-1',
    proposal_name: 'Protein folding',
    call_uuid: 'call-1',
    call_name: 'Spring call',
    round_name: 'Round 1',
    awarded_limits: { gpu: 10, cpu: 500 },
    requested_limits: { cpu: 1000, gpu: 10 },
    can_read: true,
  },
} as any;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
);

const AwardedCell = getAwardColumns('provider-1').find(
  (column) => column.id === 'limits',
).render as FC<{ row: any }>;

describe('Awards: the awarded amounts', () => {
  beforeEach(() => {
    offeringMock.mockReset();
  });

  it('names each component, with its unit, awarded against requested', async () => {
    offeringMock.mockResolvedValue({
      data: {
        components: [
          { type: 'cpu', name: 'CPU hours', measured_unit: 'hours' },
          { type: 'gpu', name: 'GPU hours', measured_unit: 'hours' },
        ],
      },
    } as any);
    render(<AwardedCell row={order} />, { wrapper });
    expect(await screen.findByText('CPU hours:')).toBeTruthy();
    expect(
      screen.getByText(/500 hours awarded of 1,?000 hours requested/),
    ).toBeTruthy();
    expect(offeringMock).toHaveBeenCalledWith({
      path: { uuid: 'offering-1' },
      query: { field: ['components'] },
    });
  });

  it('shows a dash for an order no award placed', () => {
    render(<AwardedCell row={{ ...order, award: null }} />, { wrapper });
    expect(screen.getByText('—')).toBeTruthy();
    expect(offeringMock).not.toHaveBeenCalled();
  });
});
