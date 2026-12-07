import { afterEach, describe, expect, it } from 'vitest';

import { LanguageUtilsService } from './languageUtils';
import { formatAmount, formatCurrency } from './money';

afterEach(() => {
  LanguageUtilsService.currentLanguage = undefined;
});

describe('formatCurrency', () => {
  it('displays two digits after comma by default', () => {
    expect(formatCurrency(100, '€', 2)).toBe('€ 100.00');
  });
});

describe('formatAmount', () => {
  it('keeps small amounts from reading as zero', () => {
    expect(formatAmount(12, 'EUR')).toBe('€12.00');
    expect(formatAmount(0.012, 'EUR')).toBe('€0.012');
    expect(formatAmount(0.0012, 'EUR')).toBe('€0.0012');
  });

  it('shortens from a thousand up and signs when asked', () => {
    expect(formatAmount(1234, 'EUR', { shorten: true })).toBe('€1.2k');
    expect(formatAmount(12, 'EUR', { signed: true })).toBe('+€12.00');
    expect(formatAmount(-12, 'EUR', { signed: true })).toBe('-€12.00');
  });

  it('has nothing to show for no amount', () => {
    expect(formatAmount(null, 'EUR')).toBeNull();
    expect(formatAmount(undefined, 'EUR')).toBeUndefined();
  });

  it('uses the locale of the UI', () => {
    LanguageUtilsService.currentLanguage = { code: 'de', label: 'de' };
    expect(formatAmount(1234.5, 'EUR')).toBe('1.234,50 €');
  });
});
