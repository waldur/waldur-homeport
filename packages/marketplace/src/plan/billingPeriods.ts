import { translate } from 'waldur-i18n-runtime';

interface BillingPeriodDescription {
  periods: string[];
  multipliers: number[];
  periodKeys: string[];
}

export function getBillingPeriods(unit: string): BillingPeriodDescription {
  switch (unit) {
    case 'hour':
      return {
        periods: [
          translate('Price per hour'),
          translate('Price per day'),
          translate('Price per 30 days'),
          translate('Price per 365 days'),
        ],
        multipliers: [1, 24, 24 * 30, 24 * 365],
        periodKeys: ['hourly', 'daily', 'monthly', 'annual'],
      };

    case 'day':
      return {
        periods: [
          translate('Price per day'),
          translate('Price per 30 days'),
          translate('Price per 365 days'),
        ],
        multipliers: [1, 30, 365],
        periodKeys: ['daily', 'monthly', 'annual'],
      };

    case 'half_month':
      return {
        periods: [
          translate('Price per half-month'),
          translate('Price per month'),
          translate('Price per year'),
        ],
        multipliers: [1, 2, 24],
        periodKeys: ['half_month', 'monthly', 'annual'],
      };

    case 'month':
      return {
        periods: [translate('Price per month'), translate('Price per year')],
        multipliers: [1, 12],
        periodKeys: ['monthly', 'annual'],
      };

    default:
      return {
        periods: [translate('Price for consumption')],
        multipliers: [1],
        periodKeys: ['consumption'],
      };
  }
}

/**
 * How many plan units (hour, day, …) one limit period spans, so that a
 * component's per-unit `subTotal` × this is what one billing of it costs: a
 * quarterly limit is billed once a quarter, for the whole quarter.
 *
 * `multipliers` and `periodKeys` come from getBillingPeriods. There is no
 * quarterly period in them, so a quarter is three months. A total limit is
 * billed once, and an unset period bills monthly, as the backend does.
 */
export const getLimitPeriodMultiplier = (
  limitPeriod: string | null | undefined,
  periodKeys: string[],
  multipliers: number[],
): number => {
  if (limitPeriod === 'total') return 1;
  const monthlyIndex = periodKeys.indexOf('monthly');
  const monthly = monthlyIndex >= 0 ? multipliers[monthlyIndex] : 1;
  if (limitPeriod === 'quarterly') return monthly * 3;
  if (limitPeriod === 'annual') {
    const annualIndex = periodKeys.indexOf('annual');
    return annualIndex >= 0 ? multipliers[annualIndex] : monthly;
  }
  return monthly;
};
