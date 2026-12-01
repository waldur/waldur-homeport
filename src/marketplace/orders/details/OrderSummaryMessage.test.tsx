import { describe, expect, it } from 'vitest';
import { BillingTypeEnum } from 'waldur-js-client';

import { getUpdateSummary } from './OrderSummaryMessage';

const COMPONENTS = [
  {
    billing_type: 'usage' as BillingTypeEnum,
    type: 'gigabytes_gpfs',
    name: 'Storage (gpfs)',
    description: 'Capacity optimized HDD',
    measured_unit: 'GB',
    limit_period: null,
    limit_amount: null,
    article_code: '',
    max_value: null,
    min_value: null,
    factor: null,
    uuid: '10ff42e159d7472fb35d4db517e6c16e',
  },
  {
    billing_type: 'usage' as BillingTypeEnum,
    type: 'gigabytes_rbd-ec',
    name: 'Storage (rbd-ec)',
    description: 'General purpose SSD',
    measured_unit: 'GB',
    limit_period: null,
    limit_amount: null,
    article_code: '',
    max_value: null,
    min_value: null,
    factor: null,
    uuid: '36d5008a3b6611eebe560242ac120002',
  },
  {
    billing_type: 'fixed' as BillingTypeEnum,
    type: 'cores',
    name: 'Cores',
    description: '',
    measured_unit: 'cores',
    limit_period: null,
    limit_amount: null,
    article_code: '',
    max_value: 500,
    min_value: 1,
    factor: 1,
    uuid: '36d506483b6611eebe560242ac120002',
  },
  {
    billing_type: 'fixed' as BillingTypeEnum,
    type: 'ram',
    name: 'RAM',
    description: '',
    measured_unit: 'GB',
    limit_period: null,
    limit_amount: null,
    article_code: '',
    max_value: 20480000,
    min_value: 1024,
    factor: 1024,
    uuid: '36d508503b6611eebe560242ac120002',
  },
  {
    billing_type: 'fixed' as BillingTypeEnum,
    type: 'storage',
    name: 'Storage',
    description: '',
    measured_unit: 'GB',
    limit_period: null,
    limit_amount: null,
    article_code: '',
    max_value: 102400000,
    min_value: 10240,
    factor: 1024,
    uuid: '36d50a8a3b6611eebe560242ac120002',
  },
] as any;

describe('OrderSummary', () => {
  const order = {
    attributes: {
      old_limits: {
        cpu: 10,
        storage: 1024 * 100,
      },
    },
    limits: {
      cpu: 30,
      storage: 1024 * 300,
    },
    resource_name: 'Demo Cloud',
    old_plan_name: 'Basic',
    new_plan_name: 'Advanced',
    old_cost_estimate: 100,
    new_cost_estimate: '300',
  };

  it('formats update summary with components', () => {
    const ctx = {
      order,
      user: 'Alice Lebowski',
      components: COMPONENTS,
    };
    expect(getUpdateSummary(ctx)).toMatchSnapshot();
  });

  it('formats update summary without components', () => {
    const ctx = {
      order,
      user: 'Alice Lebowski',
      components: [],
    };
    expect(getUpdateSummary(ctx as any)).toMatchSnapshot();
  });
});

describe('getUpdateSummary for a quoted prepaid limit change', () => {
  const quotedOrder = (cost: number) =>
    ({
      limits: { storage: 200 },
      attributes: { old_limits: { storage: 50 }, cost_lines: [] },
      old_cost_estimate: 0,
      new_cost_estimate: cost,
    }) as any;

  it('states the one-time charge, not a monthly fee', () => {
    const summary = getUpdateSummary({
      order: quotedOrder(2150.4),
      user: 'Alice',
      components: [],
    } as any);

    expect(summary).toMatch(/costs .*2,150\.40 for the rest of the term/);
    expect(summary).not.toMatch(/monthly fee/);
  });

  it('states a credit as a credit', () => {
    const summary = getUpdateSummary({
      order: quotedOrder(-153.6),
      user: 'Alice',
      components: [],
    } as any);

    expect(summary).toMatch(/credited .*153\.60/);
  });
});
