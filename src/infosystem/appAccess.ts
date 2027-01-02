import { isAppOffered } from '@/core/microApps';

const COSTS_APP = 'infosystem-costs';
const RESILIENCE_APP = 'infosystem-resilience';

/** The Costs and planning app: the price calculator and the Plan pages. */
export const isCostsAppOffered = () => isAppOffered(COSTS_APP);

/** The Resilience and DR app: resilience, disaster recovery and its settings. */
export const isResilienceAppOffered = () => isAppOffered(RESILIENCE_APP);
