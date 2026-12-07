import { UIRouter } from '@uirouter/core';

import { describeWindow, FeedbackContext } from 'waldur-feedback';
import { lastEventId } from 'waldur-telemetry';

import { ENV } from '@/core/config';
import { getUserLocale } from '@/i18n/LanguageUtilsService';
import { getTheme } from '@/theme/ThemeStorage';

// Shared with the micro-apps' widget.
export { describeBrowser } from 'waldur-feedback';

const SECRET_PARAM = /token|secret|code|key|password/i;

/** What the portal's widget sends besides the user's own words. */
export const captureContext = (
  router: UIRouter,
  scope: { customerUuid?: string; projectUuid?: string },
): FeedbackContext => {
  const entries = Object.entries(router.globals.params).filter(
    ([key, value]) => key !== '#' && typeof value === 'string' && value,
  ) as [string, string][];
  // Invitation and reset links carry their secret in the address.
  const secrets = entries.filter(([key]) => SECRET_PARAM.test(key));
  const params = Object.fromEntries(
    entries.filter(([key]) => !SECRET_PARAM.test(key)),
  );
  const path = secrets.reduce(
    (current, [, value]) => current.split(value).join('…'),
    window.location.pathname,
  );
  return {
    route_name: router.globals.current.name,
    route_params: Object.keys(params).length ? params : undefined,
    path,
    frontend_version: ENV.buildId,
    ...describeWindow(),
    locale: getUserLocale(),
    theme: getTheme() ?? 'light',
    customer_uuid: scope.customerUuid,
    project_uuid: scope.projectUuid,
    sentry_event_id: lastEventId(),
  };
};
