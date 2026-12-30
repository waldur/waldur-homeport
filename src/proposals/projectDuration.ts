import { DateTime } from 'luxon';

import { formatISODate } from '@/core/dateUtils';
import {
  formatPrepaidMonthsCap,
  getMonthsUntil,
} from '@/marketplace/details/plan/prepaidConstraints';

export { formatPrepaidMonthsCap };

export {
  formatProjectDuration,
  getProjectDuration,
  type ProjectDuration,
} from 'waldur-proposals';

/**
 * The longest prepaid subscription a call's fixed duration admits, in whole
 * months from today. Null when the call fixes nothing; 0 when it is shorter
 * than a month. The period selector offers exactly these lengths, and the
 * backend refuses a longer one.
 */
export const getPrepaidMonthsCap = (
  fixedDays?: number | null,
): number | null => {
  if (!fixedDays || fixedDays <= 0) {
    return null;
  }
  const today = formatISODate(DateTime.now());
  return Math.max(
    0,
    getMonthsUntil(DateTime.now().plus({ days: fixedDays }).toISODate(), today),
  );
};

/**
 * The cap as the backend states it, when the call payload carries it — the
 * same helper allocation validates against — else measured here. Kept as a
 * fallback only for a call fetched with a field list that leaves it out.
 */
export const resolvePrepaidMonthsCap = (call: {
  max_prepaid_duration_months?: number | null;
  fixed_duration_in_days?: number | null;
}): number | null =>
  call.max_prepaid_duration_months !== undefined
    ? call.max_prepaid_duration_months
    : getPrepaidMonthsCap(call.fixed_duration_in_days);
