import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PropertyList } from 'waldur-ui';

import { CostChangeField } from './OrderCommonFields';

const renderField = (order: Record<string, unknown>) =>
  render(
    <PropertyList>
      <CostChangeField
        order={order as any}
        offering={{} as any}
        shouldConcealPrices={false}
      />
    </PropertyList>,
  );

describe('CostChangeField', () => {
  it('shows a quoted prepaid limit change as a one-time cost', () => {
    renderField({
      plan_unit: 'month',
      old_cost_estimate: 0,
      new_cost_estimate: 2150.4,
      attributes: { old_limits: { storage: 50 }, cost_lines: [] },
    });

    expect(screen.getByText('Cost of this change')).toBeInTheDocument();
    expect(screen.queryByText('Cost change')).not.toBeInTheDocument();
    expect(screen.queryByText(/\/mo/)).not.toBeInTheDocument();
  });

  it('keeps the per-period change for other orders', () => {
    renderField({
      plan_unit: 'month',
      old_cost_estimate: 10,
      new_cost_estimate: 15,
      attributes: { old_limits: { gpu: 40 } },
    });

    expect(screen.getByText('Cost change')).toBeInTheDocument();
  });

  it('keeps the per-period change for a renewal', () => {
    renderField({
      plan_unit: 'month',
      old_cost_estimate: 10,
      new_cost_estimate: 15,
      attributes: { action: 'renew', cost_lines: [] },
    });

    expect(screen.getByText('Cost change')).toBeInTheDocument();
  });
});
