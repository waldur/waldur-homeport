import { UIRouter } from '@uirouter/core';

import { lastEventId } from 'waldur-telemetry';

import { ENV } from '@/core/config';
import { translate } from '@/i18n';
import { getUserLocale } from '@/i18n/LanguageUtilsService';
import { getTheme } from '@/theme/ThemeStorage';

import { FeedbackContext } from '../types';

// Checked in order: Edge's agent also names Chrome and Safari, Chrome's names
// Safari, Android's names Linux and iOS's names Mac OS X.
const BROWSERS: [string, RegExp][] = [
  ['Edge', /Edg\/(\d+)/],
  ['Firefox', /Firefox\/(\d+)/],
  ['Chrome', /Chrome\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari\//],
];
const SYSTEMS = ['Android', 'iPhone', 'iPad', 'Windows', 'Mac OS X', 'Linux'];

export const describeBrowser = (userAgent: string) => {
  const browser = BROWSERS.map(
    ([name, pattern]) => [name, pattern.exec(userAgent)?.[1]] as const,
  ).find(([, version]) => version);
  const os = SYSTEMS.find((system) => userAgent.includes(system));
  return [
    browser ? `${browser[0]} ${browser[1]}` : translate('Unknown browser'),
    os,
  ]
    .filter(Boolean)
    .join(' / ');
};

const SECRET_PARAM = /token|secret|code|key|password/i;

/** What the widget sends besides the user's own words; see #670. */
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
    browser: describeBrowser(navigator.userAgent),
    viewport: `${window.innerWidth} × ${window.innerHeight} @${window.devicePixelRatio}x`,
    locale: getUserLocale(),
    theme: getTheme() ?? 'light',
    customer_uuid: scope.customerUuid,
    project_uuid: scope.projectUuid,
    sentry_event_id: lastEventId(),
  };
};

export const getContextLabels = (): Record<keyof FeedbackContext, string> => ({
  route_name: translate('Page'),
  route_params: translate('Page parameters'),
  path: translate('Address'),
  frontend_version: translate('Version'),
  browser: translate('Browser'),
  viewport: translate('Window size'),
  locale: translate('Language'),
  theme: translate('Theme'),
  customer_uuid: translate('Organization'),
  project_uuid: translate('Project'),
  sentry_event_id: translate('Last error ID'),
  element: translate('Selected element'),
});

export const formatContextValue = (
  key: keyof FeedbackContext,
  value: FeedbackContext[keyof FeedbackContext],
) => {
  if (key === 'element' && value && typeof value === 'object') {
    const element = value as FeedbackContext['element'];
    const label = element.label ?? element.selector;
    return element.page ? `${label} · ${element.page}` : label;
  }
  if (key === 'route_params' && value && typeof value === 'object') {
    return Object.entries(value)
      .map(([param, paramValue]) => `${param}=${paramValue}`)
      .join(', ');
  }
  return String(value);
};
