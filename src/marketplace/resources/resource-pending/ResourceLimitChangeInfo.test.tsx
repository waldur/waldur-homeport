import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResourceLimitChangeInfo } from './ResourceLimitChangeInfo';

const conceal = vi.hoisted(() => ({ prices: false }));
vi.mock('@/marketplace/common/useShouldConcealPrices', () => ({
  useShouldConcealPrices: () => conceal.prices,
}));

// Stub heavy presentational dependencies — we want to assert on the period-aware
// suffix wired into the table cells, not the surrounding order summary chrome.
vi.mock('@/marketplace/orders/details/OrderDetailsQuickBody', () => ({
  OrderDetailsQuickBody: () => null,
}));
vi.mock('@/marketplace/orders/details/OrderStateField', () => ({
  OrderStateField: () => null,
}));
vi.mock('@/marketplace/service-providers/dashboard/ChangesAmountBadge', () => ({
  ChangesAmountBadge: ({ changes }: { changes: number }) => (
    <span data-testid="badge">{changes}</span>
  ),
}));
vi.mock('./CostEstimatedChangeView', () => ({
  CostEstimatedChangeView: ({
    message,
    change,
  }: {
    message: string;
    change?: string;
  }) => (
    <p data-testid="cost-view">
      {message}: {change ?? 'old -> new'}
    </p>
  ),
}));

const buildResource = () =>
  ({
    end_date: null,
    order_in_progress: {
      uuid: 'order-uuid',
      created_by_full_name: 'Alice',
      created_by_username: 'alice',
      created: '2026-01-15T00:00:00Z',
      state: 'pending-consumer',
      plan_unit: 'month',
      plan_uuid: 'plan-uuid',
      limits: { gpu: 100 },
    },
    limits: { gpu: 40 },
    current_usages: { gpu: 0 },
  }) as any;

const buildOffering = (limitPeriod: string) =>
  ({
    type: 'Generic',
    plans: [
      {
        uuid: 'plan-uuid',
        unit: 'month',
        prices: { gpu: 0.5 },
      },
    ],
    components: [
      {
        type: 'gpu',
        name: 'GPU hours',
        measured_unit: 'h',
        is_boolean: false,
        billing_type: 'limit',
        limit_period: limitPeriod,
      },
    ],
  }) as any;

describe('ResourceLimitChangeInfo', () => {
  it('renders one Impact column with one-time suffix for TOTAL limit_period', () => {
    render(
      <ResourceLimitChangeInfo
        resource={buildResource()}
        offering={buildOffering('total')}
      />,
    );

    // Single Impact column header (the multi-period day/30/365 split is gone)
    const impactHeaders = screen.getAllByText(/^Impact$/);
    expect(impactHeaders).toHaveLength(1);

    // The TOTAL-period total row carries the one-time suffix
    expect(screen.getByText(/One-time total/)).toBeInTheDocument();
    expect(screen.getAllByText(/one-time/).length).toBeGreaterThan(0);
  });

  it('renders monthly suffix for MONTH limit_period', () => {
    render(
      <ResourceLimitChangeInfo
        resource={buildResource()}
        offering={buildOffering('month')}
      />,
    );

    expect(screen.getByText(/Monthly total/)).toBeInTheDocument();
    expect(screen.getAllByText(/\/mo/).length).toBeGreaterThan(0);
  });
});

describe('ResourceLimitChangeInfo fee message', () => {
  const dayResource = () => {
    const resource = buildResource();
    return {
      ...resource,
      order_in_progress: {
        ...resource.order_in_progress,
        plan_unit: 'day',
        old_cost_estimate: 20,
        new_cost_estimate: 50,
      },
    };
  };

  it('reads as one-time when only one-time limits change', () => {
    render(
      <ResourceLimitChangeInfo
        resource={dayResource()}
        offering={buildOffering('total')}
      />,
    );

    const view = screen.getByTestId('cost-view');
    expect(view).toHaveTextContent(/^Cost change: \+.*30\.00 one-time$/);
    expect(view).not.toHaveTextContent(/daily/);
  });

  it('leaves a renewal that changes a one-time limit as it was', () => {
    // A renewal's estimates price the renewal, so their difference is not
    // the cost of the limit change.
    const resource = dayResource();
    render(
      <ResourceLimitChangeInfo
        resource={{
          ...resource,
          order_in_progress: {
            ...resource.order_in_progress,
            attributes: {
              ...(resource.order_in_progress.attributes as object),
              action: 'renew',
            },
          },
        }}
        offering={buildOffering('total')}
      />,
    );

    expect(screen.getByTestId('cost-view')).toHaveTextContent(
      'New estimated daily fee: old -> new',
    );
  });

  it('keeps the plan unit fee when a monthly limit changes', () => {
    render(
      <ResourceLimitChangeInfo
        resource={dayResource()}
        offering={buildOffering('month')}
      />,
    );

    expect(screen.getByTestId('cost-view')).toHaveTextContent(
      'New estimated daily fee: old -> new',
    );
  });
});

describe('ResourceLimitChangeInfo for a prepaid order with a recorded quote', () => {
  const prepaidOffering = {
    type: 'Generic',
    plans: [{ uuid: 'plan-uuid', unit: 'month', prices: { storage: 2.56 } }],
    components: [
      {
        type: 'storage',
        name: 'Storage',
        measured_unit: 'TB',
        billing_type: 'one',
        is_prepaid: true,
      },
    ],
  } as any;

  const prepaidResource = (attributes: Record<string, unknown>) =>
    ({
      end_date: '2027-07-03',
      order_in_progress: {
        uuid: 'order-uuid',
        created_by_full_name: 'Alice',
        created_by_username: 'alice',
        created: '2026-11-26T10:00:00Z',
        state: 'pending-provider',
        plan_unit: 'month',
        plan_uuid: 'plan-uuid',
        limits: { storage: 200 },
        attributes: { old_limits: { storage: 50 }, ...attributes },
      },
      limits: { storage: 50 },
      current_usages: { storage: 0 },
    }) as any;

  it('shows the recorded charge, not a monthly fee change', () => {
    render(
      <ResourceLimitChangeInfo
        resource={prepaidResource({
          cost_lines: [
            {
              component_type: 'storage',
              start: '2026-11-26',
              end: '2027-07-03',
              months: 8,
              current_limit: '50',
              new_limit: '200',
              quantity: '1200',
              unit_price: '2.56',
              total: '3072.00',
              discount_percent: '30',
              discount_total: '921.60',
              discount_deferred: false,
            },
          ],
        })}
        offering={prepaidOffering}
      />,
    );

    // The badge carries the net charge for the row.
    expect(
      screen
        .getAllByTestId('badge')
        .map((badge) => badge.textContent)
        .some((text) => Number(text).toFixed(2) === '2150.40'),
    ).toBe(true);
    expect(
      screen.getByText('Charge for remaining 8 months'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Estimated impact/)).not.toBeInTheDocument();
  });

  it('shows where a lowered limit moves the end date', () => {
    render(
      <ResourceLimitChangeInfo
        resource={{
          ...prepaidResource({ cost_lines: [], new_end_date: '2029-04-08' }),
          order_in_progress: {
            ...prepaidResource({}).order_in_progress,
            limits: { storage: 20 },
            attributes: {
              old_limits: { storage: 50 },
              cost_lines: [],
              new_end_date: '2029-04-08',
            },
          },
        }}
        offering={prepaidOffering}
      />,
    );

    expect(screen.getByText(/End date moves to/)).toBeInTheDocument();
  });
});

describe('ResourceLimitChangeInfo with prices concealed', () => {
  afterEach(() => {
    conceal.prices = false;
  });

  it('shows the limits and their change but no prices', () => {
    conceal.prices = true;
    render(
      <ResourceLimitChangeInfo
        resource={buildResource()}
        offering={buildOffering('total')}
      />,
    );

    expect(screen.getByText('GPU hours')).toBeInTheDocument();
    expect(screen.getByText(/100 h/)).toBeInTheDocument();
    expect(screen.queryByText('Impact')).toBeNull();
    expect(screen.queryByText(/Estimated impact/)).toBeNull();
    expect(screen.queryByText(/one-time/)).toBeNull();
    expect(screen.queryByTestId('cost-view')).toBeNull();
  });

  it('shows the prices when they are not concealed', () => {
    render(
      <ResourceLimitChangeInfo
        resource={buildResource()}
        offering={buildOffering('total')}
      />,
    );

    expect(screen.getByText('Impact')).toBeInTheDocument();
    expect(screen.getByTestId('cost-view')).toBeInTheDocument();
  });
});
