import {
  infosystemComponentsList,
  InfosystemEnvironmentSummary,
  infosystemEnvironmentsEstimate,
} from 'waldur-js-client';

import { getErrorStatus } from '@/error/utils';

export const ENVIRONMENT_COST_QUERY_KEY = 'InfosystemEnvironmentCost';

export interface EnvironmentCost {
  /** Per month, for the resources bound now; null when not shown. */
  current: number | null;
  /** Per month, with the planned components ordered as planned. */
  withPlanned: number | null;
  /** How many planned components there are. */
  planned: number;
  /** Planned components the estimate could not price (no project, no plan). */
  plannedUnpriced: boolean;
  /** Usage-based components are left out of the figures. */
  partial: boolean;
}

const toNumber = (value: string | null | undefined) =>
  value === null || value === undefined ? null : Number(value);

/**
 * What an environment costs a month: its bound resources, and its planned
 * components priced as if they were ordered. A staging copy is often all
 * planned, so the bound resources alone would read as free.
 */
export const environmentCostQuery = (
  environment: InfosystemEnvironmentSummary,
) => ({
  queryKey: [ENVIRONMENT_COST_QUERY_KEY, environment.uuid],
  queryFn: async (): Promise<EnvironmentCost> => {
    const planned = await infosystemComponentsList({
      query: {
        environment_uuid: environment.uuid,
        kind: ['planned'],
        page_size: 200,
      },
    }).then((response) => response.data);
    const price = (withPlanned: boolean) =>
      infosystemEnvironmentsEstimate({
        path: { uuid: environment.uuid },
        body: {
          changes: withPlanned
            ? planned.map((component) => ({
                action: 'add' as const,
                component: component.uuid,
              }))
            : [],
        },
      }).then((response) => response.data);
    let plannedUnpriced = false;
    let estimate;
    if (planned.length) {
      try {
        estimate = await price(true);
      } catch (error) {
        // A planned component the estimate refuses (one with no project to
        // go to, or no plan): the bound resources are still priced.
        if (getErrorStatus(error) !== 400) throw error;
        plannedUnpriced = true;
      }
    }
    estimate = estimate || (await price(false));
    const current = toNumber(estimate.environment_current_monthly);
    return {
      current,
      withPlanned:
        planned.length && !plannedUnpriced
          ? toNumber(estimate.environment_monthly?.changed)
          : current,
      planned: planned.length,
      plannedUnpriced,
      partial: estimate.not_estimated.length > 0,
    };
  },
  // A refusal does not change on retry.
  retry: false,
});
