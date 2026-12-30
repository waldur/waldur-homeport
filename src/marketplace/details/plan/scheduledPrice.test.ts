import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { getScheduledPrice, getScheduledPriceDate } from './scheduledPrice';

const plan = (price: string, future: string | null) =>
  ({ prices: { gpu: price }, future_prices: { gpu: future } }) as any;

describe('getScheduledPrice', () => {
  it('returns a price that differs from the current one', () => {
    expect(getScheduledPrice(plan('0', '2.5000000000'), 'gpu')).toBe(2.5);
    expect(getScheduledPrice(plan('2.5', '0'), 'gpu')).toBe(0);
  });

  it('is undefined when nothing changes', () => {
    expect(getScheduledPrice(plan('2.5', null), 'gpu')).toBeUndefined();
    expect(
      getScheduledPrice(plan('2.50', '2.5000000000'), 'gpu'),
    ).toBeUndefined();
    expect(getScheduledPrice({ prices: {} } as any, 'gpu')).toBeUndefined();
  });
});

describe('getScheduledPriceDate', () => {
  it('is the first day of next month in UTC', () => {
    expect(
      getScheduledPriceDate(DateTime.fromISO('2026-12-30T12:00:00Z')),
    ).toBe('2027-01-01');
    // Still November in UTC.
    expect(
      getScheduledPriceDate(
        DateTime.fromISO('2026-12-01T01:00:00+02:00', { setZone: true }),
      ),
    ).toBe('2026-12-01');
  });
});
