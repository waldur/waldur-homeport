import { describe, expect, it } from 'vitest';

import { monthCost, ownPlanPrice, quotaImpact } from './pricing';

const devSandbox = {
  current_usages: { cores: 3, ram: 6144 },
  limits: { cores: 4, ram: 8192 },
};

describe('quotaImpact', () => {
  it('adds the size to what the quota uses', () => {
    expect(quotaImpact(devSandbox, { cores: 1, ram: 2048 })).toEqual({
      cores: { used: 3, after: 4, limit: 4 },
      ram: { used: 6144, after: 8192, limit: 8192 },
      fits: true,
      short: undefined,
    });
  });

  it('says which part does not fit', () => {
    expect(quotaImpact(devSandbox, { cores: 2, ram: 4096 })).toMatchObject({
      fits: false,
      short: 'cores',
    });
    expect(
      quotaImpact(
        {
          current_usages: { cores: 0, ram: 8000 },
          limits: { cores: 8, ram: 8192 },
        },
        { cores: 1, ram: 2048 },
      ),
    ).toMatchObject({ fits: false, short: 'ram' });
  });

  it('treats a missing or negative limit as unlimited', () => {
    expect(
      quotaImpact({ limits: { cores: -1 } }, { cores: 64, ram: 1 }).fits,
    ).toBe(true);
    expect(quotaImpact(undefined, { cores: 64, ram: 1 }).fits).toBe(true);
  });
});

describe('ownPlanPrice', () => {
  it('ignores the parent offering plans a VM offering lists', () => {
    expect(
      ownPlanPrice({
        uuid: 'vm-offering',
        plans: [
          { url: '/api/offerings/tenant-offering/plans/1/', unit_price: '10' },
        ],
      }),
    ).toBeUndefined();
  });

  it('reads a priced plan of the offering itself', () => {
    expect(
      ownPlanPrice({
        uuid: 'vm-offering',
        plans: [
          {
            url: '/api/offerings/vm-offering/plans/1/',
            unit_price: '12.5',
            unit: 'month',
          },
        ],
      }),
    ).toEqual({ amount: 12.5, unit: 'month' });
  });
});

describe('monthCost', () => {
  it('takes the invoice as the figure so far', () => {
    expect(
      monthCost(1450.22, true, { current: '1450.06', total: '1450.06' }),
    ).toEqual({ soFar: 1450.22, fromEstimate: false, expected: undefined });
  });

  it('shows the month estimate only above what is billed', () => {
    expect(monthCost(100, true, { current: '90', total: '300' })).toEqual({
      soFar: 100,
      fromEstimate: false,
      expected: 300,
    });
  });

  it('falls back to the estimate when no invoice lines are visible', () => {
    expect(monthCost(0, false, { current: '42.5', total: '80' })).toEqual({
      soFar: 42.5,
      fromEstimate: true,
      expected: 80,
    });
  });
});
