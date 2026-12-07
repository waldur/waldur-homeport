import { describe, expect, it } from 'vitest';

import { formatMoney } from './useFormatMoney';

describe('formatMoney', () => {
  it('formats an amount in an ISO currency', () => {
    expect(formatMoney(12.5, 'EUR')).toMatch(/12[.,]50/);
    expect(formatMoney('3', 'USD')).toMatch(/3[.,]00/);
  });

  it('puts a currency name that is no ISO code after the amount', () => {
    expect(formatMoney(2, 'credits')).toBe('2.00 credits');
  });

  it('has nothing to show for no amount', () => {
    expect(formatMoney(null, 'EUR')).toBeUndefined();
    expect(formatMoney('', 'EUR')).toBeUndefined();
    expect(formatMoney('n/a', 'EUR')).toBeUndefined();
  });
});
