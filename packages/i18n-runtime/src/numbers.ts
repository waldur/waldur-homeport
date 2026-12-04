import { getUserLocale } from './languageUtils';

/**
 * Format a numeric value with locale-aware thousands separators.
 * When `compact` is true, uses compact notation (e.g. 1.2M, 1K)
 * suitable for dense UI like dashboard cards.
 *
 * `maximumFractionDigits` applies to both notations. Left unset, compact keeps
 * its one place and the plain notation keeps Intl's own default of three —
 * which is a cap, not a promise, so a caller that can hold more precision than
 * that has to say so. See `formatComponentQuantity`, where the precision a
 * component declares for its limit is what decides.
 */
export const formatUsageValue = (
  value: number | string,
  compact?: boolean,
  maximumFractionDigits?: number,
): string => {
  if (value === null || value === undefined) return '';
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return String(value);

  const locale = getUserLocale();

  if (compact) {
    return new Intl.NumberFormat(locale, {
      notation: 'compact',
      maximumFractionDigits: maximumFractionDigits ?? 1,
    }).format(num);
  }

  // An undefined option is the same to Intl as an absent one, so the default
  // path formats exactly as it did before the option was threaded through.
  return new Intl.NumberFormat(locale, { maximumFractionDigits }).format(num);
};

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

const FILESIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/**
 * A size in the largest binary unit it fills, one decimal rounded down:
 * 700 (MB) is "700 MB", 1.29 × 1024² is "1.2 TB". `-1` is unlimited ("∞"),
 * anything that is not a number "?".
 */
export const formatFilesize = (
  input,
  fromUnit = 'MB',
  toUnit = 'B',
  customSuffix = '',
) => {
  if (isNaN(parseFloat(input)) || !isFinite(input)) {
    return '?';
  }

  if (input === -1) {
    return '∞';
  }

  if (input === 0) {
    return input;
  }

  if (input < 0) {
    input *= -1;
  }

  let startUnit = FILESIZE_UNITS.indexOf(fromUnit);
  let endUnit = FILESIZE_UNITS.indexOf(toUnit);
  if (startUnit === -1) {
    return '?';
  }
  if (endUnit <= startUnit) {
    endUnit = -1;
  }

  while (endUnit === -1 ? input >= 1024 : endUnit > startUnit) {
    input /= 1024;
    startUnit++;
  }

  return (
    Math.floor(input * 10) / 10 + ' ' + FILESIZE_UNITS[startUnit] + customSuffix
  );
};
