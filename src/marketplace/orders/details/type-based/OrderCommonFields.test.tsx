import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PropertyList } from 'waldur-ui';

import { getLimitChangeData } from '@/marketplace/resources/change-limits/utils';

import { CostChangeField } from './OrderCommonFields';

const renderField = (
  order: Record<string, unknown>,
  limitChange?: Parameters<typeof CostChangeField>[0]['limitChange'],
) =>
  render(
    <PropertyList>
      <CostChangeField
        order={order as any}
        offering={{} as any}
        shouldConcealPrices={false}
        limitChange={limitChange}
      />
    </PropertyList>,
  );

/** A day plan's storage limit raised 10 -> 20, billed by the given period. */
const storageChange = (limitPeriod: string) =>
  getLimitChangeData(
    { unit: 'day', prices: { storage: 0.5 } },
    {
      type: 'Generic',
      components: [
        {
          type: 'storage',
          name: 'Storage',
          measured_unit: 'GB',
          billing_type: 'limit',
          limit_period: limitPeriod,
        },
      ],
    },
    { storage: 20 },
    { storage: 10 },
    {},
    true,
  );

const dayOrder = {
  plan_unit: 'day',
  old_cost_estimate: 6,
  new_cost_estimate: 11,
  attributes: { old_limits: { storage: 10 } },
};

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

  it('labels a change to a one-time limit as one-time', () => {
    renderField(dayOrder, storageChange('total'));

    expect(screen.getByText('Cost change')).toBeInTheDocument();
    expect(screen.getByText(/\+.*5\.00 one-time/)).toBeInTheDocument();
    expect(screen.queryByText(/\/day/)).not.toBeInTheDocument();
  });

  it('keeps the per-plan-unit change for a monthly limit', () => {
    renderField(dayOrder, storageChange('month'));

    expect(screen.getByText('Cost change')).toBeInTheDocument();
    expect(screen.getByText(/\+.*5\.00\/day/)).toBeInTheDocument();
    expect(screen.queryByText(/one-time/)).not.toBeInTheDocument();
  });
});
