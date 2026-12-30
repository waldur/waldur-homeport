import { describe, expect, it } from 'vitest';
import { Offering, OrderDetails } from 'waldur-js-client';

import {
  getBilledLimits,
  getChoices,
  getMonthlyLimitsFee,
  getPlanSwitchData,
} from './utils';

const limitPlan = {
  uuid: 'limit',
  name: 'Reserved',
  unit: 'month',
  billing_mode: 'inherit',
  prices: { cores: '10', ram: '1' },
  components: [
    { type: 'cores', billing_type: 'limit', measured_unit: 'cores' },
    { type: 'ram', billing_type: 'limit', measured_unit: 'GB' },
  ],
};

const usagePlan = {
  uuid: 'usage',
  name: 'Pay as you go',
  unit: 'month',
  billing_mode: 'usage',
  prices: { cores: '0.5', ram: '0.1' },
  components: [
    { type: 'cores', billing_type: 'usage', measured_unit: 'core-hours' },
    { type: 'ram', billing_type: 'usage', measured_unit: 'GB-hours' },
  ],
};

const offering = {
  type: 'Basic',
  plans: [limitPlan, usagePlan],
  components: [
    {
      type: 'cores',
      name: 'Cores',
      billing_type: 'limit',
      measured_unit: 'cores',
      is_builtin: true,
    },
    {
      type: 'ram',
      name: 'RAM',
      billing_type: 'limit',
      measured_unit: 'GB',
      is_builtin: true,
    },
  ],
} as unknown as Offering;

describe('getPlanSwitchData', () => {
  it('prices a limit-to-usage switch per side', () => {
    const order = {
      old_plan_uuid: 'limit',
      new_plan_uuid: 'usage',
      limits: { cores: 4, ram: 8 },
    } as unknown as OrderDetails;
    const data = getPlanSwitchData(order, offering);
    const cores = data.components.find((c) => c.type === 'cores');
    expect(cores.oldBillingType).toBe('limit');
    expect(cores.newBillingType).toBe('usage');
    expect(cores.oldSubTotal).toBe(40);
    expect(cores.newSubTotal).toBe(0);
    expect(cores.newPrice).toBe(0.5);
    expect(cores.newMeasuredUnit).toBe('core-hours');
    expect(cores.bothLimit).toBe(false);
    expect(cores.changedSubTotal).toBe(0);
    expect(data.hasUsageSide).toBe(true);
    expect(data.totalPeriods[0]).toBe(48);
  });

  it('keeps the difference when both plans are limit-based', () => {
    const cheaper = {
      ...limitPlan,
      uuid: 'cheap',
      prices: { cores: '5', ram: '1' },
    };
    const order = {
      old_plan_uuid: 'limit',
      new_plan_uuid: 'cheap',
      limits: { cores: 4, ram: 8 },
    } as unknown as OrderDetails;
    const data = getPlanSwitchData(order, {
      ...offering,
      plans: [limitPlan, cheaper],
    } as unknown as Offering);
    const cores = data.components.find((c) => c.type === 'cores');
    expect(cores.bothLimit).toBe(true);
    expect(cores.changedSubTotal).toBe(-20);
    expect(data.hasUsageSide).toBe(false);
  });
});

describe('getBilledLimits', () => {
  it('lists the limits a limit plan bills, priced with that plan', () => {
    const rows = getBilledLimits(offering, limitPlan as any, {
      cores: 4,
      ram: 8,
    });
    expect(rows).toEqual([
      {
        type: 'cores',
        name: 'Cores',
        limit: 4,
        measured_unit: 'cores',
        price: 10,
        subTotal: 40,
      },
      {
        type: 'ram',
        name: 'RAM',
        limit: 8,
        measured_unit: 'GB',
        price: 1,
        subTotal: 8,
      },
    ]);
  });

  it('is empty for a usage plan', () => {
    expect(getBilledLimits(offering, usagePlan as any, { cores: 4 })).toEqual(
      [],
    );
  });
});

describe('getChoices', () => {
  const gpu = { type: 'B200', name: 'B200 GPU', measured_unit: 'GPU-hours' };
  const vpc = {
    ...limitPlan,
    unit_price: '0',
    switch_price: '0',
    quotas: { cores: 0, ram: 0, B200: 0 },
    prices: { ...limitPlan.prices, B200: '0' },
    components: [...limitPlan.components, { ...gpu, billing_type: 'usage' }],
  };
  const vpcWithGpus = {
    ...vpc,
    uuid: 'gpus',
    name: 'With GPUs',
    prices: { ...limitPlan.prices, B200: '2.5' },
  };
  const vpcOffering = {
    ...offering,
    plans: [vpc, vpcWithGpus],
    components: [...offering.components, { ...gpu, billing_type: 'usage' }],
  } as any;
  const resource = { limits: { cores: 16, ram: 32 } } as any;
  const get = (conceal = false) =>
    getChoices(vpcOffering, resource, undefined, conceal) as any[];

  it('prices the limits of the resource on each plan', () => {
    const [plain, withGpus] = get();
    expect(plain.cores).toBe(16);
    expect(plain.ram).toBe(32);
    expect(plain.price).toMatch(/192\.00$/);
    expect(withGpus.price).toMatch(/192\.00 \+ usage$/);
  });

  it('shows the rate of usage-based components', () => {
    const [plain, withGpus] = get();
    expect(plain.B200).toBe('No charge');
    expect(withGpus.B200).toMatch(/2\.50 per GPU-hours$/);
  });

  it('shows a rate that starts next month', () => {
    const scheduled = { ...vpc, future_prices: { B200: '2.5' } };
    const [choice] = getChoices(
      { ...vpcOffering, plans: [scheduled] },
      resource,
    ) as any[];
    expect(choice.B200).toMatch(
      /^No charge \(from .+: .*2\.50 per GPU-hours\)$/,
    );
  });

  it('shows no rate when prices are hidden', () => {
    expect(get(true).map((choice) => choice.B200)).toEqual([
      'Metered',
      'Metered',
    ]);
  });
});

describe('getMonthlyLimitsFee', () => {
  const limits = { cores: 4, ram: 8 };
  const fee = (plan: object) =>
    getMonthlyLimitsFee(offering, plan as any, limits);

  it('counts the limits of a plan that also bills usage', () => {
    const mixed = {
      ...limitPlan,
      prices: { ...limitPlan.prices, B200: '2.5' },
      components: [
        ...limitPlan.components,
        { type: 'B200', billing_type: 'usage', measured_unit: 'GPU-hours' },
      ],
    };
    expect(fee(mixed)).toBe(48);
  });

  it('is zero without limits billed by the month', () => {
    expect(fee(usagePlan)).toBe(0);
    expect(fee({ ...limitPlan, unit: 'day' })).toBe(0);
    expect(
      fee({
        ...limitPlan,
        components: limitPlan.components.map((component) => ({
          ...component,
          limit_period: 'total',
        })),
      }),
    ).toBe(0);
  });
});
