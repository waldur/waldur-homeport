import { afterEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';

import { isOrderStartDateRequired } from './useOrderStartDateBounds';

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
