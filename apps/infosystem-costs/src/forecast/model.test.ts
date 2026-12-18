import { describe, expect, it } from 'vitest';

import {
  amountInYear,
  forecastCosts,
  forecastSizings,
  ForecastEnvironment,
  firstYearMonthly,
  growthOf,
} from './model';

const production: ForecastEnvironment = {
  id: 'prod',
  name: 'Production',
  amounts: { vcpu: 10, ram: 100 },
  rate: 0,
  growth: { vcpu: 10 },
};
const test: ForecastEnvironment = {
  id: 'test',
  name: 'Test',
  amounts: { vcpu: 2 },
  rate: 0,
  growth: {},
};

const row = (key: string, monthly: string | null, fits = true) => ({
  key,
  plan_uuid: fits ? 'plan' : null,
  plan_name: fits ? 'Standard' : null,
  limits: {},
  monthly,
  fits,
  problem: fits ? '' : 'No plan covers the sizing.',
  usage_components: [],
});

describe('amountInYear', () => {
  it('compounds growth and rounds up to a whole unit', () => {
    expect(amountInYear(10, 10, 1)).toBe(10);
    expect(amountInYear(10, 10, 2)).toBe(11);
    expect(amountInYear(10, 10, 3)).toBe(13); // 12.1
    expect(amountInYear(4, 10, 2)).toBe(5); // 4.4
  });

  it('is not tipped over by floating point', () => {
    // 100 * 1.1 is 110.00000000000001.
    expect(amountInYear(100, 10, 2)).toBe(110);
  });

  it('keeps nothing at nothing', () => {
    expect(amountInYear(0, 50, 5)).toBe(0);
  });
});

describe('growthOf', () => {
  it("takes the environment's rate unless the component grows otherwise", () => {
    const environment = { ...production, rate: 5, growth: { vcpu: 10 } };
    expect(growthOf(environment, 'vcpu')).toBe(10);
    expect(growthOf(environment, 'ram')).toBe(5);
  });

  it('grows every component at the rate', () => {
    expect(
      forecastSizings([{ ...test, rate: 50 }], ['vcpu'], 2).map(
        (item) => item.sizing.vcpu,
      ),
    ).toEqual([2, 3]);
  });
});

describe('forecastSizings', () => {
  it('names each environment in each year and sizes every component', () => {
    expect(forecastSizings([production, test], ['vcpu', 'ram'], 2)).toEqual([
      { key: 'prod:1', sizing: { vcpu: 10, ram: 100 } },
      { key: 'prod:2', sizing: { vcpu: 11, ram: 100 } },
      { key: 'test:1', sizing: { vcpu: 2, ram: 0 } },
      { key: 'test:2', sizing: { vcpu: 2, ram: 0 } },
    ]);
  });
});

describe('forecastCosts', () => {
  const offering = {
    offering_uuid: 'o',
    offering_name: 'Cloud',
    provider_name: 'Provider',
    complete: true,
    rows: [
      row('prod:1', '100.00'),
      row('prod:2', '110.00'),
      row('test:1', '10.00'),
      row('test:2', '10.00'),
    ],
  };

  it('adds years up per environment, per year and cumulatively', () => {
    const costs = forecastCosts(offering, [production, test], 2);
    expect(costs.byEnvironment.prod).toEqual([1200, 1320]);
    expect(costs.yearly).toEqual([1320, 1440]);
    expect(costs.cumulative).toEqual([1320, 2760]);
    expect(costs.total).toBe(2760);
    expect(costs.complete).toBe(true);
    expect(firstYearMonthly(offering)).toBe(110);
  });

  it('leaves out what no plan covers and says so', () => {
    const costs = forecastCosts(
      {
        ...offering,
        rows: [...offering.rows.slice(0, 3), row('test:2', null, false)],
      },
      [production, test],
      2,
    );
    expect(costs.byEnvironment.test).toEqual([120, null]);
    expect(costs.problems.test).toEqual(['', 'No plan covers the sizing.']);
    expect(costs.yearly).toEqual([1320, 1320]);
    expect(costs.complete).toBe(false);
  });
});
