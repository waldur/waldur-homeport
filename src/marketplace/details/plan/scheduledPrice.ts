import { DateTime } from 'luxon';
import { BasePublicPlan } from 'waldur-js-client';

/**
 * The price a plan's component gets on the 1st of next month, or undefined
 * when none is scheduled. A price set on a plan that resources already use
 * waits for the next month.
 */
export const getScheduledPrice = (
  plan: Pick<BasePublicPlan, 'prices' | 'future_prices'>,
  componentType: string,
): number | undefined => {
  // The API returns null, which its schema does not say.
  const scheduled = plan.future_prices?.[componentType] as
    string | null | undefined;
  if (scheduled === null || scheduled === undefined) {
    return undefined;
  }
  const price = Number(scheduled);
  return price === (Number(plan.prices?.[componentType]) || 0)
    ? undefined
    : price;
};

/** The day scheduled prices start to apply: billing months are in UTC. */
export const getScheduledPriceDate = (now: DateTime = DateTime.utc()): string =>
  now.toUTC().plus({ months: 1 }).startOf('month').toISODate();
