import { User, UserMe } from 'waldur-js-client';

import { isMicroAppOffered, mergeFeatureFlags } from 'waldur-shell';

import { ENV } from '@/core/config';
import store from '@/store/store';
import { getUser } from '@/workspace/selectors';

const COSTS_APP = 'infosystem-costs';
const RESILIENCE_APP = 'infosystem-resilience';

/**
 * Whether the signed-in user may open a micro-app, by the rule the app's own
 * shell applies: the operator's setting for the app, else the
 * user.show_micro_apps feature (staff and support may open any app). A
 * portal tab or link into an app that is not offered would only reach the
 * app's "not available" page, so it is not shown.
 */
const isAppOffered = (app: string) => {
  // The store holds /users/me/ narrowed to User; the per-user features and
  // the operator's settings ride along.
  const user = getUser(store.getState()) as
    (User & Partial<Pick<UserMe, 'features' | 'micro_apps'>>) | undefined;
  if (!user) return false;
  return isMicroAppOffered(
    app,
    {
      isStaff: Boolean(user.is_staff),
      isSupport: Boolean(user.is_support),
      microApps: user.micro_apps,
    },
    mergeFeatureFlags(ENV.FEATURES, user.features),
  );
};

/** The Costs and planning app: the price calculator and the Plan pages. */
export const isCostsAppOffered = () => isAppOffered(COSTS_APP);

/** The Resilience and DR app: resilience, disaster recovery and its settings. */
export const isResilienceAppOffered = () => isAppOffered(RESILIENCE_APP);
