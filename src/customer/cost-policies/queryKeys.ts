/** The policy behind a flag, as the bars on a resource and a project read it. */
export const ATTRIBUTED_COST_POLICY_KEY = 'PolicyAttributionCostPolicy';
export const PROJECT_RESOURCE_ALERTS_KEY = 'project-resource-alerts';

/** What shows a policy's effect outside the policy lists: to be loaded again
 * when a policy, or the credit it counts, changes. */
export const COST_POLICY_EFFECT_QUERIES = [
  { queryKey: [ATTRIBUTED_COST_POLICY_KEY] },
  { queryKey: [PROJECT_RESOURCE_ALERTS_KEY] },
];
