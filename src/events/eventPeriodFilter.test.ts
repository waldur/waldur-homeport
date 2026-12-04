import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { eventPeriodFilter } from './eventPeriodFilter';

const seconds = (iso: string) => DateTime.fromISO(iso).toSeconds();

describe('eventPeriodFilter', () => {
  it('sends nothing without a range', () => {
    expect(eventPeriodFilter({})).toEqual({});
    expect(eventPeriodFilter(undefined)).toEqual({});
  });

  it('starts at the beginning of the first day', () => {
    expect(eventPeriodFilter({ start_date: '2025-03-01' })).toEqual({
      created_from: seconds('2025-03-01T00:00:00'),
    });
  });

  it('includes the whole last day: created_to is exclusive', () => {
    expect(eventPeriodFilter({ end_date: '2025-03-31' })).toEqual({
      created_to: seconds('2025-04-01T00:00:00'),
    });
  });

  it('leaves out a date that does not parse', () => {
    expect(
      eventPeriodFilter({ start_date: '2025-13-40', end_date: 'yesterday' }),
    ).toEqual({});
  });

  it('reads a range picked back to front the right way round', () => {
    expect(
      eventPeriodFilter({ start_date: '2025-03-31', end_date: '2025-03-01' }),
    ).toEqual({
      created_from: seconds('2025-03-01T00:00:00'),
      created_to: seconds('2025-04-01T00:00:00'),
    });
  });

  it('sends whole seconds', () => {
    const { created_from, created_to } = eventPeriodFilter({
      start_date: '2025-03-01',
      end_date: '2025-03-01',
    });
    expect(Number.isInteger(created_from)).toBe(true);
    expect(Number.isInteger(created_to)).toBe(true);
    expect(created_to - created_from).toBe(24 * 60 * 60);
  });
});
