import { translate } from 'waldur-i18n-runtime';

import { FeedbackContext } from './types';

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

/** The browser, window size and pixel ratio, as every report sends them. */
export const describeWindow = () => ({
  browser: describeBrowser(navigator.userAgent),
  viewport: `${window.innerWidth} × ${window.innerHeight} @${window.devicePixelRatio}x`,
});

export const getContextLabels = (): Record<keyof FeedbackContext, string> => ({
  micro_app: translate('App'),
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
