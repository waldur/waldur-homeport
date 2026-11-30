import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { LimitsUpdate } from './LimitsUpdate';

vi.mock('@/marketplace/common/useShouldConcealPrices', () => ({
  useShouldConcealPrices: () => false,
}));
vi.mock('./OrderCommonFields', async () => {
  const actual = await vi.importActual<any>('./OrderCommonFields');
  return {
    ...actual,
    RequestedByField: () => null,
    RequestCommentField: () => null,
    DescriptionField: () => null,
    CostChangeField: () => null,
  };
});
vi.mock('@/price/PriceTooltip', () => ({
  PriceTooltip: () => null,
}));

const buildOrder = () =>
  ({
    project_uuid: 'project-uuid',
    plan_uuid: 'plan-uuid',
    plan_unit: 'month',
    offering_type: 'Generic',
    limits: { gpu: 100 },
    attributes: { old_limits: { gpu: 40 } },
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

describe('LimitsUpdate', () => {
  it('appends "one-time" suffix to prices for TOTAL limit_period components', () => {
    render(
      <LimitsUpdate order={buildOrder()} offering={buildOffering('total')} />,
    );

    // Row prices and the totals row all carry the period suffix
    const oneTimeMatches = screen.getAllByText(/one-time/);
    expect(oneTimeMatches.length).toBeGreaterThan(0);
    expect(screen.getByText(/One-time total change/)).toBeInTheDocument();
  });

  it('appends "/mo" suffix to prices for MONTH limit_period components', () => {
    render(
      <LimitsUpdate order={buildOrder()} offering={buildOffering('month')} />,
    );

    expect(screen.getAllByText(/\/mo/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Monthly total change/)).toBeInTheDocument();
  });

  it("prices prepaid components over the resource's real remaining months, instead of always showing 0", () => {
    const sixMonthsOut = new Date();
    sixMonthsOut.setMonth(sixMonthsOut.getMonth() + 6);
    const order = {
      ...buildOrder(),
      resource_end_date: sixMonthsOut.toISOString().slice(0, 10),
    };
    const offering = {
      type: 'Generic',
      plans: [{ uuid: 'plan-uuid', unit: 'month', prices: { gpu: 2 } }],
      components: [
        {
          type: 'gpu',
          name: 'GPU',
          measured_unit: 'h',
          is_boolean: false,
          billing_type: 'one_time',
          is_prepaid: true,
        },
      ],
    } as any;

    render(<LimitsUpdate order={order} offering={offering} />);

    // Without resource_end_date wired through, this always rendered as
    // "Total for remaining 0 months" with every price at 0.
    expect(
      screen.queryByText(/Total for remaining 0 months/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Total for remaining [1-9]\d* months/),
    ).toBeInTheDocument();
  });

  it("anchors remaining months to the order's creation date, not to today", () => {
    // 6 months of prepaid subscription, purchased at order.created. The
    // order's own Cost change (backend-computed, frozen at creation) was
    // priced over that full 6. This breakdown must show the same 6, no
    // matter what today's real date is when the test runs -- not a live
    // "months left as of right now" that would only agree with the Cost
    // change figure on the day the order was created.
    //
    // Fixed dates rather than "today plus/minus N months": Date#setMonth()
    // rolls over into the following month when the current day-of-month
    // doesn't exist in the target month (e.g. day 31 landing on a 30-day
    // month), which silently shifted this gap to 7 months on some real
    // calendar days (e.g. Aug 31 or Mar 31) and flaked this exact assertion.
    // The 15th exists in every month, so fixed mid-month dates sidestep the
    // whole class of bug and make the test's result independent of when it
    // actually runs.
    const created = '2026-03-15T00:00:00.000Z';
    const endDate = '2026-09-15';

    const order = {
      ...buildOrder(),
      created,
      resource_end_date: endDate,
    };
    const offering = {
      type: 'Generic',
      plans: [{ uuid: 'plan-uuid', unit: 'month', prices: { gpu: 2 } }],
      components: [
        {
          type: 'gpu',
          name: 'GPU',
          measured_unit: 'h',
          is_boolean: false,
          billing_type: 'one_time',
          is_prepaid: true,
        },
      ],
    } as any;

    render(<LimitsUpdate order={order} offering={offering} />);

    expect(
      screen.getByText(/Total for remaining 6 months/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Total for remaining 3 months/),
    ).not.toBeInTheDocument();
  });
});

describe('LimitsUpdate for a prepaid order with a recorded quote', () => {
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

  const prepaidOrder = (attributes: Record<string, unknown>, limit: number) =>
    ({
      project_uuid: 'project-uuid',
      plan_uuid: 'plan-uuid',
      offering_type: 'Generic',
      limits: { storage: limit },
      resource_end_date: '2027-07-03',
      created: '2026-11-26T10:00:00Z',
      attributes: {
        old_limits: { storage: limit === 200 ? 50 : 200 },
        ...attributes,
      },
    }) as any;

  const recordedLine = (overrides = {}) => ({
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
    ...overrides,
  });

  it('shows the recorded charge and the allocation discount', () => {
    render(
      <LimitsUpdate
        order={prepaidOrder({ cost_lines: [recordedLine()] }, 200)}
        offering={prepaidOffering}
      />,
    );

    expect(
      screen.getByText(/200 TB allocation: 30% volume discount/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Charge for remaining 8 months'),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/2,150\.40/).length).toBeGreaterThan(0);
  });

  it('shows where a lowered limit moved the end date', () => {
    render(
      <LimitsUpdate
        order={prepaidOrder({ cost_lines: [], new_end_date: '2029-04-08' }, 50)}
        offering={prepaidOffering}
      />,
    );

    expect(screen.getByText(/End date moves to/)).toBeInTheDocument();
    // The term is still running: a quote with no lines is no expired term.
    expect(
      screen.queryByText('Prepaid period expired'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Charge for remaining \d+ months/),
    ).toBeInTheDocument();
  });

  it('names the months the line was priced for, not the months left now', () => {
    render(
      <LimitsUpdate
        order={{
          ...prepaidOrder({ cost_lines: [recordedLine()] }, 200),
          // Renewed since the order: the resource now ends much later.
          resource_end_date: '2028-07-03',
        }}
        offering={prepaidOffering}
      />,
    );

    expect(
      screen.getAllByText(/for remaining 8 months/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText(/for remaining 20 months/),
    ).not.toBeInTheDocument();
  });

  it('shows a dash for a lowered limit that was neither credited nor moved', () => {
    render(
      <LimitsUpdate
        order={prepaidOrder({ cost_lines: [] }, 50)}
        offering={prepaidOffering}
      />,
    );

    // No zero charge priced for the months left on the row itself.
    expect(screen.queryByText(/0\.00 for remaining/)).not.toBeInTheDocument();
  });

  it('keeps the plan-based prices for an order without a recorded quote', () => {
    render(
      <LimitsUpdate order={prepaidOrder({}, 200)} offering={prepaidOffering} />,
    );

    expect(screen.queryByText(/allocation:/)).not.toBeInTheDocument();
    // Still priced from the plan, with the old and new prices and their change.
    expect(
      screen.getAllByText(/Total for remaining \d+ months change/).length,
    ).toBe(1);
  });
});
