import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import { OfferingDemand } from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { ModalProvider } from 'waldur-ui';

import { DemandComponentsRow } from './DemandComponentsRow';
import { groupDemandRows } from './offeringDemand';

const gpu = {
  type: 'gpu_hours',
  name: 'GPU hours',
  measured_unit: 'hours',
  limit_period: 'total',
  call_pool: { offered: 120_000, awarded: 20_000, remaining: 100_000 },
  round_pool: { offered: 50_000, awarded: 20_000, remaining: 30_000 },
};

const base = {
  offering_uuid: 'o1',
  offering_name: 'Booster partition',
  provider_uuid: 'provider1',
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

const rows = [
  {
    ...base,
    state_group: 'accepted',
    proposals_count: 1,
    components: [{ ...gpu, requested: 30_000, awarded: 20_000 }],
  },
  { ...base, state_group: 'closed', proposals_count: 1, components: [] },
] as OfferingDemand[];

// What an app puts around a table: its query client, tables store and modals.
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <Provider store={createTablesStore()}>
      <ModalProvider>{children}</ModalProvider>
    </Provider>
  </QueryClientProvider>
);

describe('DemandComponentsRow', () => {
  it('opens a round to its amounts per component and the pools', async () => {
    const [spring] = groupDemandRows(rows);
    render(<DemandComponentsRow row={spring} />, { wrapper });
    expect(await screen.findByText('20K')).toBeTruthy();
    expect(screen.getByText('30K')).toBeTruthy();
    expect(screen.getByText('30K of 50K left')).toBeTruthy();
    expect(screen.getByText('100K of 120K left')).toBeTruthy();
  });
});
