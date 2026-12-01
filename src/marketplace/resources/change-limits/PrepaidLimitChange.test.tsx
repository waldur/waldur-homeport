import { screen, waitFor } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import {
  LimitChangeEstimateLine,
  LimitChangeEstimateResponse,
  marketplaceResourcesEstimateLimitChange,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ChangeLimitsComponent } from './ChangeLimitsComponent';
import { PrepaidPriceField } from './PrepaidPriceField';
import {
  applyLimitChangeEstimate,
  getLimitChangeData,
  getRemainingCalendarMonths,
} from './utils';

// 50 TB of prepaid storage at 2.56 per TB per month, raised to 200 TB with
// 8 months left (the case reported from the portal).
const offering = {
  type: 'Marketplace.Basic',
  components: [
    {
      type: 'storage',
      name: 'Storage',
      measured_unit: 'TB',
      billing_type: 'one',
      is_prepaid: true,
    },
  ],
  plugin_options: {},
} as any;
const plan = {
  name: 'RDV storage plan',
  prices: { storage: 2.56 },
  unit: 'month',
};

const line = (overrides: Partial<LimitChangeEstimateLine> = {}) =>
  ({
    component_type: 'storage',
    component_name: 'Storage',
    current_limit: 50,
    new_limit: 200,
    unit_price: '2.56',
    measured_unit: 'TB',
    period_start: '2026-11-26',
    period_end: '2027-07-03',
    months: 8,
    months_exact: '7.2333333333',
    days: 219,
    quantity: '1200',
    total: '3072.00',
    discount_percent: '30',
    discount_total: '921.60',
    discount_deferred: false,
    ...overrides,
  }) as LimitChangeEstimateLine;

const estimate = (
  overrides: Partial<LimitChangeEstimateResponse> = {},
): LimitChangeEstimateResponse => ({
  lines: [line()],
  remaining_months: 8,
  remaining_months_exact: '7.2333333333',
  remaining_days: 219,
  end_date: '2027-07-03',
  new_end_date: '2027-07-03',
  discount_total: '921.60',
  total: '2150.40',
  ...overrides,
});

const baseState = () =>
  getLimitChangeData(
    plan,
    offering,
    { storage: 200 },
    { storage: 50 },
    { storage: 0 },
    true,
    false,
    '2027-07-03',
    '2026-11-26',
  );

describe('Pricing a prepaid limit change', () => {
  it('shows the charge for the difference, not the whole new limit', () => {
    const state = applyLimitChangeEstimate(
      baseState(),
      undefined,
      getRemainingCalendarMonths('2027-07-03', '2026-11-26'),
    );

    // 150 x 2.56 x 7 7/30 calendar months, not 200 x 2.56 for the term.
    expect(state.components[0].price).toBeCloseTo(2777.6);
    expect(state.components[0].changedPrice).toBe(0);
    expect(state.periodTotals[0].total).toBeCloseTo(2777.6);
    expect(state.periodTotals[0].label).toBe(
      'Charge for remaining 7.23 months',
    );
  });

  it('shows the quoted charge net of the volume discount', () => {
    const state = applyLimitChangeEstimate(baseState(), estimate(), 8);

    expect(state.components[0].price).toBeCloseTo(2150.4);
    expect(state.components[0].estimate?.discount_percent).toBe('30');
    expect(state.periodTotals[0].total).toBeCloseTo(2150.4);
  });

  it('labels a credit as a credit', () => {
    const lowered = getLimitChangeData(
      plan,
      offering,
      { storage: 50 },
      { storage: 200 },
      { storage: 0 },
      true,
      false,
      '2027-07-03',
      '2026-11-26',
    );
    const state = applyLimitChangeEstimate(
      lowered,
      estimate({
        lines: [
          line({
            current_limit: 200,
            new_limit: 50,
            total: '-3072.00',
            discount_total: '0',
            discount_percent: '0',
          }),
        ],
        total: '-3072.00',
        discount_total: '0',
      }),
      8,
    );

    expect(state.components[0].price).toBeCloseTo(-3072);
    expect(state.periodTotals[0].label).toBe(
      'Credit for remaining 7.23 months',
    );
  });

  it('shows where a lowered limit moves the end date', () => {
    const lowered = getLimitChangeData(
      plan,
      offering,
      { storage: 50 },
      { storage: 200 },
      { storage: 0 },
      true,
      false,
      '2027-07-03',
      '2026-11-26',
    );
    const state = applyLimitChangeEstimate(
      lowered,
      estimate({ lines: [], total: '0', new_end_date: '2029-04-08' }),
      8,
    );

    expect(state.components[0].movedEndDate).toBe('2029-04-08');
    expect(state.components[0].price).toBe(0);
  });

  it('leaves components that are not prepaid alone', () => {
    const base = getLimitChangeData(
      { prices: { cores: 1 }, unit: 'month' },
      {
        ...offering,
        components: [{ type: 'cores', name: 'Cores', billing_type: 'limit' }],
      },
      { cores: 10 },
      { cores: 5 },
      {},
      true,
    );

    expect(applyLimitChangeEstimate(base, estimate(), 8)).toEqual({
      ...base,
      components: base.components,
      periodTotals: base.periodTotals,
    });
  });
});

describe('getRemainingCalendarMonths', () => {
  it('counts whole months back from the end and a fraction at the start', () => {
    // 3 Dec 2026 to 3 Jul 2027 is 7 months, plus 7 of the 30 days from
    // 3 Nov to 3 Dec.
    expect(getRemainingCalendarMonths('2027-07-03', '2026-11-26')).toBeCloseTo(
      7 + 7 / 30,
    );
    expect(getRemainingCalendarMonths('2027-11-25', '2026-11-26')).toBeCloseTo(
      11 + 29 / 30,
    );
    // A 31-day month and a leap year are whole.
    expect(getRemainingCalendarMonths('2027-02-01', '2027-01-01')).toBe(1);
    expect(getRemainingCalendarMonths('2028-11-25', '2027-11-25')).toBe(12);
    // A clamped month end counts the calendar fraction: 28/31.
    expect(getRemainingCalendarMonths('2027-02-28', '2027-01-31')).toBeCloseTo(
      28 / 31,
    );
    // An ended period is nothing.
    expect(getRemainingCalendarMonths('2026-01-01', '2026-02-01')).toBe(0);
  });
});

describe('PrepaidPriceField', () => {
  it('names the allocation that sets the discount tier', () => {
    renderWithProviders(
      <PrepaidPriceField
        price={2150.4}
        suffix=" for 7.23 months, to 3 Jul 2027"
        line={line()}
      />,
    );

    expect(
      screen.getByText(/200 TB allocation: 30% volume discount/),
    ).toBeInTheDocument();
  });

  it('shows a lowered limit as a credit at the discount it was charged at', () => {
    renderWithProviders(
      <PrepaidPriceField
        price={-2150.4}
        suffix=" for 7.23 months, to 3 Jul 2027"
        line={line({
          current_limit: 200,
          new_limit: 50,
          total: '-3072.00',
          discount_total: '-921.60',
        })}
      />,
    );

    expect(screen.getByText(/^Credit \S+2,150\.40/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Credited at the 30% volume discount it was charged with/,
      ),
    ).toBeInTheDocument();
  });

  it('says when the discount is left to the invoice', () => {
    renderWithProviders(
      <PrepaidPriceField
        price={3072}
        suffix=""
        line={line({
          discount_percent: '0',
          discount_total: '0',
          discount_deferred: true,
        })}
      />,
    );

    expect(screen.getByText(/applied on the invoice/)).toBeInTheDocument();
  });
});

describe('ChangeLimitsComponent with a prepaid change', () => {
  const data = {
    resource: { uuid: 'res-uuid', end_date: '2027-07-03' },
    offering,
    plan,
    limitSerializer: (limits) => limits,
    usages: { storage: 0 },
    limits: { storage: 50 },
    initialValues: { limits: { storage: 50 } },
    offeringLimits: { storage: { min: 0, max: 1000 } },
    concealBillingInfo: false,
  } as any;

  const renderInForm = (props = {}) =>
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        initialValues={{ limits: { storage: 200 } }}
        render={() => (
          <ChangeLimitsComponent
            data={data}
            orderCanBeApproved
            readOnly
            {...props}
          />
        )}
      />,
    );

  it('asks the backend for the charge and shows the end date it leaves', async () => {
    vi.mocked(marketplaceResourcesEstimateLimitChange).mockResolvedValue({
      data: estimate({ new_end_date: '2027-08-27', lines: [], total: '0' }),
    } as any);

    renderInForm();

    await waitFor(() =>
      expect(marketplaceResourcesEstimateLimitChange).toHaveBeenCalledWith({
        path: { uuid: 'res-uuid' },
        body: { limits: { storage: 200 } },
      }),
    );
    expect(
      await screen.findByText(/so the end date moves to/),
    ).toBeInTheDocument();
  });

  it('leaves a renewal to price the change itself', () => {
    vi.mocked(marketplaceResourcesEstimateLimitChange).mockClear();

    renderInForm({ quotePrepaidChange: false });

    expect(marketplaceResourcesEstimateLimitChange).not.toHaveBeenCalled();
  });
});
