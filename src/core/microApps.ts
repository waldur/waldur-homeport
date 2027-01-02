import { User, UserMe } from 'waldur-js-client';

import { isMicroAppOffered, mergeFeatureFlags } from 'waldur-shell';

import { ENV } from '@/core/config';
import store from '@/store/store';
import { getUser } from '@/workspace/selectors';

/**
 * Whether the signed-in user may open a micro-app, by the rule the app's own
 * shell applies: the operator's setting for the app, else the
 * user.show_micro_apps feature (staff and support may open any app). A
 * portal tab or link into an app that is not offered would only reach the
 * app's "not available" page, so it is not shown.
 */
export const isAppOffered = (app: string) => {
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

/**
 * A micro-app's page: under the portal's own base, as nginx serves every
 * apps/* member (docs/micro-apps.md), so the URL follows a relocated
 * deployment too.
 */
export const appUrl = (app: string, path = '') =>
  `${import.meta.env.BASE_URL}${app}/${path}`;
