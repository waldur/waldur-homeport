import { BaseProviderPlan, OfferingComponent } from 'waldur-js-client';

import { getScheduledPrice } from '@/marketplace/details/plan/scheduledPrice';

export type GpuPlan = Pick<
  BaseProviderPlan,
  'name' | 'archived' | 'resources_count' | 'prices' | 'future_prices'
>;

export interface GpuBillingGap {
  /** The alias in the flavor, which a component has to have as its type. */
  model: string;
  problem: 'no-component' | 'not-usage-based' | 'no-price';
  /** The plans without a price, for `no-price`. */
  plans?: string[];
}

/** An archived plan still bills the resources that are on it. */
const isBilling = (plan: GpuPlan) => !plan.archived || plan.resources_count > 0;

const hasPrice = (plan: GpuPlan, type: string) =>
  (getScheduledPrice(plan, type) ?? (Number(plan.prices?.[type]) || 0)) > 0;

/**
 * GPU models that flavors offer but the offering does not charge for. Billing
 * leaves them out without an error, so the provider has to be told.
 */
export const getGpuBillingGaps = (
  models: string[],
  components: Pick<OfferingComponent, 'type' | 'billing_type'>[],
  plans: GpuPlan[],
): GpuBillingGap[] => {
  return models.flatMap((model): GpuBillingGap[] => {
    const component = components.find((item) => item.type === model);
    if (!component) {
      return [{ model, problem: 'no-component' }];
    }
    if (component.billing_type !== 'usage') {
      return [{ model, problem: 'not-usage-based' }];
    }
    const unpriced = plans.filter(
      (plan) => isBilling(plan) && !hasPrice(plan, model),
    );
    return unpriced.length
      ? [
          {
            model,
            problem: 'no-price',
            plans: unpriced.map((plan) => plan.name),
          },
        ]
      : [];
  });
};
