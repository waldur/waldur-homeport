import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { PlanComparison } from './PlanComparison';

// The table needs a store. The cells are what is under test, so render the GPU
// row's directly.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ fetch: vi.fn(), rows: [] }),
}));
vi.mock('@/table/Table', () => ({
  default: (props: any) =>
    props.columns.map((column: any, index: number) => (
      <div key={index}>
        {column.render({
          row: { kind: 'component', ...gpu, byPlan: { vpc: priced } },
        })}
      </div>
    )),
}));

const gpu = {
  type: 'B200',
  name: 'NVIDIA B200 GPU',
  billing_type: 'usage',
  measured_unit: 'GPU-hours',
};

const priced = { ...gpu, price: 0, subTotal: 0, amount: 0 };

const offering = (future: string | null) =>
  ({
    uuid: `offering-${future}`,
    type: 'OpenStack.Tenant',
    components: [gpu],
    plans: [
      {
        uuid: 'vpc',
        name: 'VPC',
        unit: 'month',
        archived: false,
        prices: { B200: '0' },
        future_prices: { B200: future },
        quotas: { B200: 0 },
        components: [gpu],
      },
    ],
  }) as any;

describe('PlanComparison', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-30T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a price that starts next month', async () => {
    renderWithProviders(<PlanComparison offering={offering('2.5')} />);
    expect(
      await screen.findByText(
        /^No charge \(from .*2027.*: .*2\.50 per GPU-hours, metered\)$/,
      ),
    ).toBeInTheDocument();
  });

  it('shows only the current price when none is scheduled', async () => {
    renderWithProviders(<PlanComparison offering={offering(null)} />);
    expect(await screen.findByText('No charge')).toBeInTheDocument();
    expect(screen.queryByText(/from/)).toBeNull();
  });
});
