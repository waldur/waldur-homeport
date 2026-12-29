import { render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BasePublicPlan, PublicOfferingDetails } from 'waldur-js-client';

import { PlanCurrencyProvider } from '../planCurrency';
import { combinePrices, useComponentsDetailPrices } from '../prices';

import { PeriodicTab } from './PeriodicTab';

const renderTab = (
  plan: Partial<BasePublicPlan>,
  offering: PublicOfferingDetails,
  limits: Record<string, number>,
  limitPeriod: 'month' | 'quarterly',
) => {
  const prices = combinePrices(
    { quotas: {}, ...plan } as BasePublicPlan,
    limits,
    {},
    offering,
  );
  const { periodic } = renderHook(() => useComponentsDetailPrices(prices))
    .result.current;
  return render(
    <PlanCurrencyProvider value="EUR">
      <PeriodicTab
        periodic={periodic}
        limitPeriod={limitPeriod}
        periodKeys={prices.periodKeys}
        periods={prices.periods}
        unit={prices.unit}
        offering={offering}
        viewMode
      />
    </PlanCurrencyProvider>,
  );
};

describe('PeriodicTab', () => {
  // A plan priced per quarter has no monthly period: its prices used to be
  // labelled "/mo" and "/month" though each one is a quarter's cost.
  it('states the prices of a plan priced per quarter per quarter', () => {
    const offering = {
      components: [{ type: 'support', name: 'support', billing_type: 'fixed' }],
    } as PublicOfferingDetails;
    renderTab(
      {
        unit: 'quarter',
        quotas: { support: 1 },
        prices: { support: '90' },
      },
      offering,
      {},
      'month',
    );

    expect(screen.getAllByText(/90\.00.*\/quarter/)).toHaveLength(2);
    expect(screen.queryByText(/\/mo/)).not.toBeInTheDocument();
  });

  // A quarterly limit is billed once a quarter: the tab used to state one
  // day's cost per quarter in the row and a month's cost as its total.
  it('states what a quarterly limit costs for the quarter', () => {
    const offering = {
      components: [
        {
          type: 'gpu',
          name: 'gpu',
          billing_type: 'limit',
          limit_period: 'quarterly',
        },
      ],
    } as PublicOfferingDetails;
    renderTab(
      { unit: 'day', prices: { gpu: '1' } },
      offering,
      { gpu: 3 },
      'quarterly',
    );

    // 3 × €1 a day × 90 days, in the row and as the tab's total.
    expect(screen.getAllByText(/270\.00.*\/quarter/)).toHaveLength(2);
    expect(screen.queryByText('Yearly estimate')).not.toBeInTheDocument();
  });
});
