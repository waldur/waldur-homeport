import { describe, expect, it } from 'vitest';

import {
  buildChanges,
  describeUnitPrice,
  formatLimit,
  getMonthOptions,
} from './scenario';

const TENANT = {
  uuid: 'r-1',
  offering_type: 'OpenStack.Tenant',
  plan_uuid: 'plan-1',
  // RAM in MB, as the API stores it.
  limits: { cores: 16, ram: 65536 },
} as any;

describe('buildChanges', () => {
  it('sends only the limits typed differently, in the API units', () => {
    const { changes, owners } = buildChanges(
      { edits: { 'r-1': { limits: { cores: 16, ram: 96 } } }, additions: [] },
      [TENANT],
    );
    expect(changes).toEqual([
      { action: 'resize', resource: 'r-1', limits: { ram: 98304 } },
    ]);
    expect(owners).toEqual(['r-1']);
  });

  it('sends a removal alone, whatever else was edited', () => {
    const { changes } = buildChanges(
      {
        edits: {
          'r-1': { removed: true, plan: 'plan-2', limits: { cores: 2 } },
        },
        additions: [],
      },
      [TENANT],
    );
    expect(changes).toEqual([{ action: 'remove', resource: 'r-1' }]);
  });

  it('sends a resize and a plan switch, then the additions', () => {
    const { changes, owners } = buildChanges(
      {
        edits: { 'r-1': { plan: 'plan-2', limits: { cores: 24 } } },
        additions: [
          { key: 'planned-c', componentUuid: 'c', planned: true },
          { key: 'copy-1', plan: 'plan-1', project: 'p-2', name: 'copy' },
        ],
      },
      [TENANT],
      'p-1',
    );
    expect(changes).toEqual([
      { action: 'resize', resource: 'r-1', limits: { cores: 24 } },
      { action: 'switch', resource: 'r-1', plan: 'plan-2' },
      { action: 'add', component: 'c', project: 'p-1' },
      { action: 'add', plan: 'plan-1', project: 'p-2', name: 'copy' },
    ]);
    expect(owners).toEqual(['r-1', 'r-1', 'planned-c', 'copy-1']);
  });
});

describe('describeUnitPrice', () => {
  it('names one unit and the plan period', () => {
    expect(
      describeUnitPrice(
        { unit_price: '0.1', measured_unit: 'cores', billing_type: 'limit' },
        'day',
      ),
    ).toBe('€0.10 per core per day');
  });

  it('keeps the decimals of a small price', () => {
    expect(
      describeUnitPrice(
        { unit_price: '0.0057', measured_unit: 'GB', billing_type: 'limit' },
        'day',
      ),
    ).toBe('€0.0057 per GB per day');
  });

  it('gives a fixed component per period only', () => {
    expect(
      describeUnitPrice(
        { unit_price: '1770', measured_unit: 'kuu', billing_type: 'fixed' },
        'month',
      ),
    ).toBe('€1,770.00 per month');
  });
});

describe('formatLimit', () => {
  it('reads like a size', () => {
    expect(
      formatLimit(16, { name: 'Cores', measured_unit: 'cores' }, 'x'),
    ).toBe('16 cores');
    expect(formatLimit(64, { name: 'RAM', measured_unit: 'GB' }, 'x')).toBe(
      '64 GB RAM',
    );
  });
});

describe('getMonthOptions', () => {
  it('offers the first of each of the next months', () => {
    expect(getMonthOptions(new Date(2026, 10, 22), 3)).toEqual([
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ]);
  });
});
