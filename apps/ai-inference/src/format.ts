import { translate } from 'waldur-i18n-runtime';
import { SpendingLimitPeriodEnum } from 'waldur-js-client';

/** "Today", "This month": the window a spending limit counts in. */
export const periodLabel = (period: SpendingLimitPeriodEnum) =>
  ({
    day: translate('Today'),
    week: translate('This week'),
    month: translate('This month'),
    quarter: translate('This quarter'),
    year: translate('This year'),
    total: translate('In total'),
  })[period] ?? period;

/** "18.6 M" for a token count. */
export const formatTokens = (count?: number | null) => {
  if (count == null) return undefined;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)} M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)} k`;
  return String(count);
};
