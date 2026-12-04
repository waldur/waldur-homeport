import { formatUsageValue } from 'waldur-i18n-runtime';

import { getUserLocale } from '@/i18n/LanguageUtilsService';

// Shared with the micro-apps (waldur-i18n-runtime).
export { formatUsageValue };

/**
 * A count for display: the user's locale decides the thousands separator, and
 * a missing count reads as 0 — an endpoint that leaves an idle counter out
 * means none, not unknown. Where missing means unknown, keep the value empty
 * and let the row show a dash.
 */
export const formatCount = (value?: number | null): string =>
  formatUsageValue(value ?? 0);

export interface LocaleNumberOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/**
 * A share of a whole in the user's locale: `0.9985` is "99.85%" in English
 * and "99,85 %" in German. `ratio` is a fraction, 0 to 1. Whole percent
 * unless the caller asks for decimals.
 */
export const formatLocalePercent = (
  ratio: number,
  {
    minimumFractionDigits = 0,
    maximumFractionDigits,
  }: LocaleNumberOptions = {},
): string =>
  new Intl.NumberFormat(getUserLocale(), {
    style: 'percent',
    minimumFractionDigits,
    maximumFractionDigits: Math.max(
      minimumFractionDigits,
      maximumFractionDigits ?? minimumFractionDigits,
    ),
  }).format(ratio);

/**
 * A plain decimal in the user's locale, without thousands separators: a
 * factor of a formula, `0.9995` in English and `0,9995` in German.
 */
export const formatLocaleDecimal = (
  value: number,
  {
    minimumFractionDigits = 0,
    maximumFractionDigits,
  }: LocaleNumberOptions = {},
): string =>
  new Intl.NumberFormat(getUserLocale(), {
    useGrouping: false,
    minimumFractionDigits,
    maximumFractionDigits: Math.max(
      minimumFractionDigits,
      maximumFractionDigits ?? 20,
    ),
  }).format(value);
