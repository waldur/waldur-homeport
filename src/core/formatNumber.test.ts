import { afterEach, describe, it, expect, vi } from 'vitest';

import { getUserLocale } from '@/i18n/LanguageUtilsService';

import {
  formatCount,
  formatLocaleDecimal,
  formatLocalePercent,
  formatUsageValue,
} from './formatNumber';

describe('formatUsageValue', () => {
  describe('standard formatting (thousands separators)', () => {
    it('formats large numbers with separators', () => {
      expect(formatUsageValue(1000)).toBe('1,000');
      expect(formatUsageValue(1000000)).toBe('1,000,000');
      expect(formatUsageValue(1234567890)).toBe('1,234,567,890');
    });

    it('does not add separators to small numbers', () => {
      expect(formatUsageValue(0)).toBe('0');
      expect(formatUsageValue(1)).toBe('1');
      expect(formatUsageValue(999)).toBe('999');
    });

    it('handles decimal numbers', () => {
      expect(formatUsageValue(1234.56)).toBe('1,234.56');
      expect(formatUsageValue(0.5)).toBe('0.5');
    });

    it('handles negative numbers', () => {
      expect(formatUsageValue(-1000)).toBe('-1,000');
      expect(formatUsageValue(-1234567)).toBe('-1,234,567');
    });

    // Intl's own default, which the plain notation inherits.
    it('rounds at three decimal places unless told otherwise', () => {
      expect(formatUsageValue(1.23456)).toBe('1.235');
    });

    it('keeps the precision a caller asks for', () => {
      expect(formatUsageValue(1.23456, false, 5)).toBe('1.23456');
      expect(formatUsageValue(1.23456, undefined, 4)).toBe('1.2346');
    });

    it('honours a precision narrower than the default', () => {
      expect(formatUsageValue(1234.56, false, 0)).toBe('1,235');
    });
  });

  describe('compact formatting', () => {
    it('abbreviates thousands', () => {
      expect(formatUsageValue(1000, true)).toBe('1K');
      expect(formatUsageValue(1200, true)).toBe('1.2K');
      expect(formatUsageValue(15000, true)).toBe('15K');
    });

    it('abbreviates millions', () => {
      expect(formatUsageValue(1000000, true)).toBe('1M');
      expect(formatUsageValue(1200000, true)).toBe('1.2M');
      expect(formatUsageValue(25000000, true)).toBe('25M');
    });

    it('abbreviates billions', () => {
      expect(formatUsageValue(1000000000, true)).toBe('1B');
      expect(formatUsageValue(1500000000, true)).toBe('1.5B');
    });

    it('does not abbreviate small numbers', () => {
      expect(formatUsageValue(0, true)).toBe('0');
      expect(formatUsageValue(999, true)).toBe('999');
    });

    it('limits to 1 decimal place', () => {
      expect(formatUsageValue(1250, true)).toBe('1.3K');
      expect(formatUsageValue(1550000, true)).toBe('1.6M');
    });

    it('takes a wider precision when asked', () => {
      expect(formatUsageValue(1250, true, 2)).toBe('1.25K');
    });
  });

  describe('string input', () => {
    it('parses numeric strings', () => {
      expect(formatUsageValue('1000')).toBe('1,000');
      expect(formatUsageValue('1000000')).toBe('1,000,000');
    });

    it('parses decimal strings from toFixed()', () => {
      expect(formatUsageValue('1234.50')).toBe('1,234.5');
      expect(formatUsageValue('1000000.00')).toBe('1,000,000');
    });

    it('returns original string for non-numeric input', () => {
      expect(formatUsageValue('abc')).toBe('abc');
      expect(formatUsageValue('')).toBe('');
    });
  });

  describe('edge cases', () => {
    it('returns empty string for null/undefined', () => {
      expect(formatUsageValue(null)).toBe('');
      expect(formatUsageValue(undefined)).toBe('');
    });

    it('handles zero', () => {
      expect(formatUsageValue(0)).toBe('0');
      expect(formatUsageValue(0, true)).toBe('0');
    });
  });
});

describe('formatCount', () => {
  it('separates thousands', () => {
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(0)).toBe('0');
  });

  it('reads a missing count as none', () => {
    expect(formatCount(undefined)).toBe('0');
    expect(formatCount(null)).toBe('0');
  });
});

describe('locale percent and decimal', () => {
  afterEach(() => {
    vi.mocked(getUserLocale).mockReturnValue('en');
  });

  it('writes English percentages and decimals', () => {
    expect(formatLocalePercent(0.07)).toBe('7%');
    expect(formatLocalePercent(0.9985, { minimumFractionDigits: 2 })).toBe(
      '99.85%',
    );
    expect(formatLocalePercent(0.99955, { maximumFractionDigits: 3 })).toBe(
      '99.955%',
    );
    expect(formatLocaleDecimal(0.9995)).toBe('0.9995');
    expect(formatLocaleDecimal(12345.5)).toBe('12345.5');
  });

  it('writes German percentages with a decimal comma and a space', () => {
    vi.mocked(getUserLocale).mockReturnValue('de');
    expect(formatLocalePercent(0.07)).toBe('7\u00a0%');
    expect(formatLocalePercent(0.9985, { minimumFractionDigits: 2 })).toBe(
      '99,85\u00a0%',
    );
    expect(formatLocaleDecimal(0.9995)).toBe('0,9995');
  });
});
