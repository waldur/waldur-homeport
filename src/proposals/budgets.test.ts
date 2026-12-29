import { describe, expect, it } from 'vitest';

import {
  canAllocateInSubmissionOrder,
  formatBudgetAmount,
  formatComponentUnit,
  getWaitingRefusal,
} from './budgets';

describe('formatComponentUnit', () => {
  it('names the period of a periodic limit', () => {
    expect(formatComponentUnit('GB', 'month')).toBe('GB per month');
    expect(formatComponentUnit('hours', 'total')).toBe('hours');
    expect(formatComponentUnit('', 'annual')).toBe('per year');
  });
});

describe('formatBudgetAmount', () => {
  it('reads an unset total as unlimited', () => {
    expect(formatBudgetAmount(null)).toBe('Unlimited');
    expect(formatBudgetAmount(40)).toBe('40');
  });
});

describe('canAllocateInSubmissionOrder', () => {
  it('offers it after the cut-off until the round is completed', () => {
    expect(
      canAllocateInSubmissionOrder({ status: 'ended', lifecycle_state: null }),
    ).toBe(true);
    expect(
      canAllocateInSubmissionOrder({
        status: 'ended',
        lifecycle_state: 'deciding',
      }),
    ).toBe(true);
    expect(
      canAllocateInSubmissionOrder({
        status: 'ended',
        lifecycle_state: 'closed',
      }),
    ).toBe(false);
    expect(
      canAllocateInSubmissionOrder({ status: 'open', lifecycle_state: null }),
    ).toBe(false);
  });
});

describe('getWaitingRefusal', () => {
  it('reads the count of proposals still before the decision', () => {
    expect(
      getWaitingRefusal({
        status: 400,
        waiting_count: 2,
        detail: 'Wait for them.',
      }),
    ).toEqual({ count: 2, detail: 'Wait for them.' });
    expect(getWaitingRefusal({ status: 400, detail: 'Other' })).toBeNull();
    expect(getWaitingRefusal({ status: 403, waiting_count: 2 })).toBeNull();
  });
});
