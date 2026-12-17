import type { ProgressVariant } from 'waldur-ui';

// The same limits as the backend policies: owners are notified at 80% and
// the limit is enforced at 100%.
const WARNING_PERCENT = 80;
const DANGER_PERCENT = 100;

/**
 * `usage` as a whole percent of `limit`. Only a limit that is really reached
 * gives 100: 99.6% is 99, so the figure and the colour never claim it early.
 */
export const getUsagePercent = (usage: number, limit: number): number => {
  const percent = Math.round((usage / limit) * 100);
  return percent === 100 && usage < limit ? 99 : percent;
};

/** Colour of a usage bar: red means the limit is reached. */
export const getUsageVariant = (percent: number): ProgressVariant =>
  percent >= DANGER_PERCENT
    ? 'danger'
    : percent >= WARNING_PERCENT
      ? 'warning'
      : 'primary';
