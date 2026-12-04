import { afterEach, describe, expect, it } from 'vitest';

import { LanguageUtilsService } from './languageUtils';
import {
  formatFilesize,
  formatLocaleDecimal,
  formatLocalePercent,
} from './numbers';

describe('formatFilesize', () => {
  it('displays value in MB without any digits after comma if value < 1 GB', () => {
    expect(formatFilesize(700)).toBe('700 MB');
  });

  it('displays value in GB without any digits after comma if value < 1 TB', () => {
    expect(formatFilesize(900 * 1024)).toBe('900 GB');
  });

  it('displays value in TB with one digit after comma if value > 1 TB', () => {
    expect(formatFilesize(1.2 * 1024 * 1024)).toBe('1.2 TB');
  });

  it('rounds value down to lower level', () => {
    expect(formatFilesize(1.29 * 1024 * 1024)).toBe('1.2 TB');
  });
});

describe('formatLocalePercent and formatLocaleDecimal', () => {
  afterEach(() => {
    LanguageUtilsService.currentLanguage = undefined;
  });

  it('writes English percentages and decimals', () => {
    LanguageUtilsService.currentLanguage = { code: 'en', label: 'en' };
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
    LanguageUtilsService.currentLanguage = { code: 'de', label: 'de' };
    expect(formatLocalePercent(0.07)).toBe('7\u00a0%');
    expect(formatLocalePercent(0.9985, { minimumFractionDigits: 2 })).toBe(
      '99,85\u00a0%',
    );
    expect(formatLocaleDecimal(0.9995)).toBe('0,9995');
  });
});
