import { portalUrl } from './portalUrl';

/**
 * Links from a micro-app into the portal, for what the app leaves to it:
 * `createPortalLinks('ai-inference').resource(uuid)`. Under the portal they
 * are paths on this origin; on a standalone dev server they point at
 * `VITE_ROOT_APP_URL` (see `portalUrl`).
 */
export const createPortalLinks = (appName: string) => ({
  /** Any page of the portal: `page('/profile/keys/')`. */
  page: (path: string) => portalUrl(appName, path),
  /** A marketplace resource's full details page: every action and the
   * history. */
  resource: (resourceUuid: string) =>
    portalUrl(appName, `/resource-details/${resourceUuid}/`),
  /** Signs out of the portal, and so of every app. */
  logout: () => portalUrl(appName, '/logout/'),
  /** The sign-in page, coming back to `next` (this page by default). */
  login: (next: string = window.location.href) =>
    portalUrl(appName, `/login/?next=${encodeURIComponent(next)}`),
});

export type PortalLinks = ReturnType<typeof createPortalLinks>;
