import { DateTime } from 'luxon';
import { afterEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';

import {
  getOrderStartDateBounds,
  isOrderStartDateRequired,
} from './useOrderStartDateBounds';

const NOW = DateTime.fromISO('2026-07-24T15:30:00');

describe('getOrderStartDateBounds', () => {
  it('starts an optional date tomorrow and lets it be cleared', () => {
    expect(getOrderStartDateBounds(undefined, false, NOW)).toEqual({
      minDate: '2026-07-25',
      maxDate: undefined,
      isClearable: true,
    });
  });

  it('allows today for a required date and keeps it set', () => {
    expect(getOrderStartDateBounds(undefined, true, NOW)).toEqual({
      minDate: '2026-07-24',
      maxDate: undefined,
      isClearable: false,
    });
  });

  it('keeps a required date within the project lifetime', () => {
    const project = { start_date: '2026-08-01', end_date: '2026-12-31' };
    expect(getOrderStartDateBounds(project, true, NOW)).toEqual({
      minDate: '2026-08-01',
      maxDate: '2026-12-31',
      isClearable: false,
    });
  });
});

describe('isOrderStartDateRequired', () => {
  const enabled = ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE;

  afterEach(() => {
    ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE = enabled;
  });

  const offering = { plugin_options: { is_order_start_date_required: true } };

  it('follows the offering option while start dates are enabled', () => {
    ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE = true;
    expect(isOrderStartDateRequired(offering)).toBe(true);
    expect(isOrderStartDateRequired({ plugin_options: {} })).toBe(false);
    expect(isOrderStartDateRequired(undefined)).toBe(false);
  });

  it('ignores the offering option while start dates are disabled', () => {
    ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE = false;
    expect(isOrderStartDateRequired(offering)).toBe(false);
  });
});
