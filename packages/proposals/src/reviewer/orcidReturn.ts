/**
 * ORCID sends every connection back to one address, the deployment's
 * `ORCID_REDIRECT_URI` (the portal's `/orcid-callback/`), whichever app
 * started it. The app that starts it remembers where the user was, so the
 * callback can return them there. Both apps share the origin, and so the
 * tab's session storage.
 */
const KEY = 'waldur/orcid/return-to';

/**
 * A path on this origin only: never another site, however it is spelled.
 * The URL parser drops tabs and newlines and reads a backslash as `/`, so the
 * path is resolved and its origin compared rather than its prefix.
 */
export const isSafeReturnPath = (path: unknown): path is string => {
  if (typeof path !== 'string' || !path.startsWith('/')) return false;
  try {
    return (
      new URL(path, window.location.origin).origin === window.location.origin
    );
  } catch {
    return false;
  }
};

export const rememberOrcidReturn = (
  path = window.location.pathname + window.location.search,
) => {
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    // Storage refused (private mode): the callback falls back to the portal.
  }
};

/** Where to go after the callback, once: the value is cleared on reading. */
export const takeOrcidReturn = (): string | undefined => {
  let path: string | null = null;
  try {
    path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    return undefined;
  }
  return isSafeReturnPath(path) ? path : undefined;
};
