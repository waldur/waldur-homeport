import {
  formatLocaleDecimal,
  formatLocalePercent,
  formatUsageValue,
} from 'waldur-i18n-runtime';

// Shared with the micro-apps (waldur-i18n-runtime).
export { formatLocaleDecimal, formatLocalePercent, formatUsageValue };

/**
 * A count for display: the user's locale decides the thousands separator, and
 * a missing count reads as 0 — an endpoint that leaves an idle counter out
 * means none, not unknown. Where missing means unknown, keep the value empty
 * and let the row show a dash.
 */
export const formatCount = (value?: number | null): string =>
  formatUsageValue(value ?? 0);
