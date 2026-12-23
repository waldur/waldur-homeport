import {
  initMatomoTracker as initMatomoTrackerCore,
  stopMatomoTracker,
} from 'waldur-telemetry';

import { getConsent, setConsent } from '@/navigation/cookies/CookiesStorage';

import { ENV } from './config';

export { MatomoInstance } from 'waldur-telemetry';

export function matomoConfigured(): boolean {
  const core = ENV.plugins?.WALDUR_CORE;
  return Boolean(core?.MATOMO_URL_BASE && core?.MATOMO_SITE_ID);
}

export function initMatomoTracker() {
  const core = ENV.plugins?.WALDUR_CORE;
  initMatomoTrackerCore({
    isAllowed: getConsent() === 'true',
    urlBase: core?.MATOMO_URL_BASE,
    siteId: core?.MATOMO_SITE_ID,
  });
}

/** Remember the decision in this browser and start or stop Matomo to match. */
export function applyAnalyticsConsent(analytics: boolean) {
  setConsent(analytics ? 'true' : 'essential');
  if (analytics) {
    initMatomoTracker();
    return;
  }
  stopMatomoTracker();
}
