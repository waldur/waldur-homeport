import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResourcePlanChangeInfo } from './ResourcePlanChangeInfo';

const conceal = vi.hoisted(() => ({ prices: false }));
vi.mock('@/marketplace/common/useShouldConcealPrices', () => ({
  useShouldConcealPrices: () => conceal.prices,
}));
vi.mock('@/marketplace/orders/details/OrderDetailsQuickBody', () => ({
  OrderDetailsQuickBody: () => null,
}));
vi.mock('./CostEstimatedChangeView', () => ({
  CostEstimatedChangeView: ({ message }: { message: string }) => (
    <p data-testid="cost-view">{message}</p>
  ),
}));

const buildResource = () =>
  ({
    order_in_progress: {
      uuid: 'order-uuid',
      project_uuid: 'project-uuid',
      customer_uuid: 'customer-uuid',
      created_by_full_name: 'Alice',
      created_by_username: 'alice',
      created: '2026-01-15T00:00:00Z',
      plan_unit: 'month',
      old_plan_name: 'Small',
      new_plan_name: 'Large',
      old_plan_billing_mode: 'limit',
      new_plan_billing_mode: 'limit',
      old_cost_estimate: 10,
      new_cost_estimate: 20,
    },
  }) as any;

describe('ResourcePlanChangeInfo', () => {
  afterEach(() => {
    conceal.prices = false;
  });

  it('shows the new plan fee when prices are visible', () => {
    render(<ResourcePlanChangeInfo resource={buildResource()} />);

    expect(screen.getByTestId('cost-view')).toHaveTextContent(
      'New monthly plan fee',
    );
  });

  it('shows the plan change but no fee when prices are concealed', () => {
    conceal.prices = true;
    render(<ResourcePlanChangeInfo resource={buildResource()} />);

    expect(screen.getByText('Small')).toBeInTheDocument();
    expect(screen.getByText('Large')).toBeInTheDocument();
    expect(screen.queryByTestId('cost-view')).toBeNull();
    expect(screen.queryByText(/Estimated cost impact depends/)).toBeNull();
  });
});
