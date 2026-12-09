import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BasePublicPlan, PublicOfferingDetails } from 'waldur-js-client';

import { getRowLabel, OrderSummaryPlanRows } from './OrderSummaryPlanRows';
import { Component } from './types';
import { combinePrices } from './utils';

vi.mock('@/features/connect', () => ({
  isFeatureVisible: vi.fn(() => false),
}));

const component = (overrides: Partial<Component>): Component =>
  ({
    name: 'Compute',
    amount: 1,
    measured_unit: 'hours',
    ...overrides,
  }) as Component;

describe('getRowLabel', () => {
  it('states the unit the amount is counted in', () => {
    expect(getRowLabel(component({ amount: 80000 }))).toBe(
      'Compute 80,000 hours',
    );
  });

  // The row used to end in a stray space for a component that counts things
  // rather than measuring them.
  it('leaves no trailing separator when there is no unit', () => {
    expect(getRowLabel(component({ amount: 3, measured_unit: '' }))).toBe(
      'Compute 3',
    );
  });

  it('reads a boolean component as enabled or disabled', () => {
    const support = component({
      name: 'Premium support',
      amount: 1,
      is_boolean: true,
    });
    expect(getRowLabel(support)).toBe('Premium support Enabled');
    expect(getRowLabel({ ...support, amount: 0 })).toBe(
      'Premium support Disabled',
    );
  });

  // Prepaid rows price a quantity over a duration, and the summary states both.
  it('keeps the duration of a prepaid row', () => {
    expect(
      getRowLabel(
        component({ amount: 24000, displayAmount: 2000, durationInMonths: 12 }),
      ),
    ).toBe('Compute 2,000 hours × 12 months');
  });

  // An offering that shows prepaid limits as a total leads with what the
  // customer gets for the subscription, not the monthly figure.
  it('leads with the total when the offering shows prepaid totals', () => {
    expect(
      getRowLabel(
        component({
          amount: 6,
          displayAmount: 3,
          durationInMonths: 2,
          showTotalAmount: true,
        }),
      ),
    ).toBe('Compute 6 hours (3 hours per month × 2 months)');
  });

  it('counts a single month in the singular', () => {
    expect(
      getRowLabel(
        component({ amount: 3, displayAmount: 3, durationInMonths: 1 }),
      ),
    ).toBe('Compute 3 hours × 1 month');
    expect(
      getRowLabel(
        component({
          amount: 3,
          displayAmount: 3,
          durationInMonths: 1,
          showTotalAmount: true,
        }),
      ),
    ).toBe('Compute 3 hours (3 hours per month × 1 month)');
  });

  it('states the plain amount when no duration applies', () => {
    expect(getRowLabel(component({ amount: 2000, displayAmount: 2000 }))).toBe(
      'Compute 2,000 hours',
    );
  });
});

// The Kubernetes plan from the support ticket: limit components with a monthly
// limit period, priced per day.
const offering = {
  components: ['cores', 'ram', 'storage'].map((type) => ({
    type,
    name: type,
    billing_type: 'limit',
    limit_period: 'month',
    measured_unit: 'unit',
  })),
} as PublicOfferingDetails;

const plan = {
  unit: 'day',
  quotas: {},
  prices: { cores: '0.072', ram: '0.0312', storage: '0.003312' },
} as unknown as BasePublicPlan;

const customer = {
  name: 'Customer',
  uuid: 'c',
  url: 'c',
  payment_profiles: [],
};

describe('OrderSummaryPlanRows total', () => {
  // The dialog used to show the day's cost, EUR 0.70, as the total under
  // rows that each state a monthly price.
  it('states the monthly total for a plan priced per day', () => {
    render(
      <OrderSummaryPlanRows
        priceData={combinePrices(
          plan,
          { cores: 4, ram: 8, storage: 50 },
          {},
          offering,
        )}
        customer={customer}
        hasTotal
      />,
    );

    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText(/21\.10.*\/mo/)).toBeInTheDocument();
    expect(screen.queryByText(/0\.70/)).not.toBeInTheDocument();
  });

  // A one-time charge is billed once: its row and "One time cost" both state
  // it as it is, and a total that includes it is not a monthly figure.
  it('states a one-time charge once on a plan priced per day', () => {
    const offeringWithSetup = {
      components: [
        {
          type: 'setup',
          name: 'setup',
          billing_type: 'one',
          is_prepaid: false,
          measured_unit: 'unit',
        },
        {
          type: 'cores',
          name: 'cores',
          billing_type: 'limit',
          limit_period: 'month',
          measured_unit: 'unit',
        },
      ],
    } as PublicOfferingDetails;
    const dayPlan = {
      unit: 'day',
      quotas: { setup: 1 },
      prices: { setup: '10', cores: '1' },
    } as unknown as BasePublicPlan;

    render(
      <OrderSummaryPlanRows
        priceData={combinePrices(dayPlan, { cores: 2 }, {}, offeringWithSetup)}
        customer={customer}
        hasTotal
      />,
    );

    // The setup row and "One time cost" both say 10, not 10 × 30 = 300.
    expect(screen.getAllByText(/^\D*10\.00$/)).toHaveLength(2);
    expect(screen.queryByText(/300\.00/)).not.toBeInTheDocument();
    expect(screen.getByText(/60\.00\/mo/)).toBeInTheDocument();
    // 2 cores × 1 × 30 days + 10 once: the first month's cost, so no "/mo".
    expect(screen.getByText(/^\D*70\.00$/)).toBeInTheDocument();
    expect(screen.queryByText(/70\.00.*\/mo/)).not.toBeInTheDocument();
  });

  // A quarterly limit is billed once a quarter, for the whole quarter: its row
  // used to show one day's price, which did not add up to the monthly total.
  it('states what a quarterly limit costs a quarter', () => {
    const offeringWithQuarter = {
      components: [
        ['cores', 'month'],
        ['gpu', 'quarterly'],
      ].map(([type, limit_period]) => ({
        type,
        name: type,
        billing_type: 'limit',
        limit_period,
        measured_unit: 'unit',
      })),
    } as PublicOfferingDetails;
    const dayPlan = {
      unit: 'day',
      quotas: {},
      prices: { cores: '1', gpu: '1' },
    } as unknown as BasePublicPlan;

    render(
      <OrderSummaryPlanRows
        priceData={combinePrices(
          dayPlan,
          { cores: 1, gpu: 3 },
          {},
          offeringWithQuarter,
        )}
        customer={customer}
        hasTotal
      />,
    );

    expect(screen.getByText(/30\.00\/mo/)).toBeInTheDocument();
    // 3 × 1 a day × 90 days, rather than one day's 3.00
    expect(screen.getByText(/270\.00\/quarter/)).toBeInTheDocument();
    // 30 a month + 270 a quarter = 120 a month
    expect(screen.getByText(/120\.00\/mo/)).toBeInTheDocument();
  });

  // A plan priced per quarter has no monthly period: its price used to be
  // labelled "/mo", three times what a month costs.
  it('states a plan priced per quarter per quarter', () => {
    const quarterPlan = {
      unit: 'quarter',
      quotas: {},
      prices: { cores: '30', ram: '0', storage: '0' },
    } as unknown as BasePublicPlan;

    render(
      <OrderSummaryPlanRows
        priceData={combinePrices(quarterPlan, { cores: 2 }, {}, offering)}
        customer={customer}
        hasTotal
      />,
    );

    // The cores row and the total
    expect(screen.getAllByText(/60\.00\/quarter/)).toHaveLength(2);
    expect(screen.queryByText(/\/mo/)).not.toBeInTheDocument();
  });

  // The review's case: one fixed component at 90 on a plan priced per quarter
  // read "90.00/mo", and on a plan priced per quantity there is no period.
  it.each([
    ['quarter', /^\D*90\.00\/quarter$/],
    ['quantity', /^\D*90\.00$/],
  ])('states a fixed price on a plan priced per %s', (unit, expected) => {
    const supportOffering = {
      components: [
        {
          type: 'support',
          name: 'support',
          billing_type: 'fixed',
          measured_unit: 'unit',
        },
      ],
    } as PublicOfferingDetails;
    const supportPlan = {
      unit,
      quotas: { support: 1 },
      prices: { support: '90' },
    } as unknown as BasePublicPlan;

    render(
      <OrderSummaryPlanRows
        priceData={combinePrices(supportPlan, {}, {}, supportOffering)}
        customer={customer}
        hasTotal
      />,
    );

    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(screen.queryByText(/\/mo/)).not.toBeInTheDocument();
  });
});
