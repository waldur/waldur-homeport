import { portalBase } from './microApps';

// Typed here rather than through vite/client, which a package cannot pull
// into the main app's compilation without its asset module types.
const env = (
  import.meta as {
    env?: { BASE_URL?: string; VITE_ROOT_APP_URL?: string };
  }
).env;

/**
 * The portal's root, for a micro-app linking back to it. Under the portal
 * (production, `dev:subpath`) the portal is this origin's root, whatever
 * `VITE_ROOT_APP_URL` says; on the standalone dev server (base `/`) it is
 * `VITE_ROOT_APP_URL`, or this origin when that is unset.
 */
export const portalRoot = (
  appName: string,
  base: string = env?.BASE_URL ?? '/',
  rootAppUrl: string | undefined = env?.VITE_ROOT_APP_URL,
) => (base !== '/' ? portalBase(base, appName) : rootAppUrl || '/');

/** A page of the portal: `portalUrl('ai-inference', '/profile/keys/')`. */
export const portalUrl = (
  appName: string,
  path: string,
  base?: string,
  rootAppUrl?: string,
) =>
  `${portalRoot(appName, base, rootAppUrl).replace(/\/$/, '')}${
    path.startsWith('/') ? path : `/${path}`
  }`;
