import { useSyncExternalStore } from 'react';

/**
 * A History API router for a micro-app: the app's routes are paths under
 * its base (`/` on a standalone dev server, `/<app>/` under the portal), and
 * the app reads them with `useRoute`. Just big enough for flat or two-level
 * apps; one that grows nested routes or route-level data loading should move
 * to react-router instead of growing this.
 */
export interface AppRouterOptions<Route> {
  /** The app's directory under apps/: names its navigation event. */
  appName: string;
  /** The route a path names. `path` is relative to the base, without a
   * leading slash (`projects/p1/keys/`). */
  parse: (path: string, search: URLSearchParams) => Route;
  /** Whether a path under the base is one of this app's pages. Every path
   * is by default; an app whose base also holds the portal's pages (none
   * yet) narrows it. */
  ownsPath?: (path: string) => boolean;
  /** The app's base; `import.meta.env.BASE_URL` by default. */
  base?: string;
}

type QueryValue = string | number | boolean | null | undefined;

interface MouseEventLike {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  button: number;
  defaultPrevented: boolean;
}

export interface AppRouter<Route> {
  /** The app's base, ending in a slash. */
  base: string;
  /** The current route; re-renders on every navigation. */
  useRoute: () => Route;
  /** The current query string (`?tab=…`, or empty); re-renders whenever it
   * changes, also when the route it parses to stays the same. */
  useSearch: () => string;
  /** The current route, outside React. */
  getRoute: () => Route;
  /**
   * The URL of one of the app's pages: the base, `path` (relative to it)
   * and a query string of the values that are set.
   * `href('environments/e1/dr/', { tab: 'packages', operation: undefined })`.
   */
  href: (path: string, query?: Record<string, QueryValue>) => string;
  navigate: (href: string) => void;
  /** Same as navigate, without a history entry: for correcting the URL. */
  replace: (href: string) => void;
  /**
   * Asks ``leave`` before navigate() or an in-app link leaves the page,
   * such as a form with answers not saved yet: false, or a blocker that
   * fails, stays. A move within the page (its query or hash) is not asked,
   * nor is replace(). The browser's back and forward and a reload are not
   * intercepted: one while the blockers are asked drops the move asked
   * about. Returns the release, for the form to call once saved or gone.
   */
  block: (leave: () => boolean | Promise<boolean>) => () => void;
  /** Whether `href` is one of this app's pages, rather than the portal's. */
  isAppHref: (href: string) => boolean;
  /** Click handler for an in-app `<a href>`: client-side unless modified
   * (a new tab or window, a download) or already handled elsewhere. */
  onLinkClick: (
    href: string,
  ) => (event: { preventDefault(): void } & MouseEventLike) => void;
  /** For waldur-ui's `LinkProvider`: this app's pages navigate
   * client-side, the portal's are plain links. */
  renderLink: (to: string) => JSX.Element;
}

// Typed here rather than through vite/client, which a package cannot pull
// into the main app's compilation without its asset module types.
const defaultBase = () =>
  (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

export const createAppRouter = <Route,>({
  appName,
  parse,
  ownsPath = () => true,
  base = defaultBase(),
}: AppRouterOptions<Route>): AppRouter<Route> => {
  const event = `${appName}:navigate`;

  const relativePath = (pathname: string) =>
    pathname.startsWith(base) ? pathname.slice(base.length) : '';

  const read = () =>
    parse(
      relativePath(window.location.pathname),
      new URLSearchParams(window.location.search),
    );

  let current = read();
  const listeners = new Set<() => void>();
  const refresh = () => {
    current = read();
    listeners.forEach((listener) => listener());
  };
  window.addEventListener('popstate', refresh);
  window.addEventListener(event, refresh);

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const getRoute = () => current;
  const href = (path: string, query: Record<string, QueryValue> = {}) => {
    const search = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        search.set(key, String(value));
      }
    });
    const text = search.toString();
    return `${base}${path.replace(/^\//, '')}${text ? `?${text}` : ''}`;
  };
  const getSearch = () => window.location.search;

  const go = (href: string) => {
    window.history.pushState(null, '', href);
    window.dispatchEvent(new Event(event));
  };
  const blockers = new Set<() => boolean | Promise<boolean>>();
  // Whether the blockers are being asked: a second move meanwhile is
  // dropped, rather than asked about again.
  let asking = false;
  // Back or forward while they are asked has moved the page already: the
  // move asked about is dropped, whatever the answer.
  let moves = 0;
  window.addEventListener('popstate', () => {
    moves += 1;
    asking = false;
  });
  const mayLeave = async () => {
    try {
      for (const leave of [...blockers]) {
        if (!(await leave())) return false;
      }
      return true;
    } catch {
      // A blocker that fails stays: the safe answer for a form in use.
      return false;
    }
  };
  const navigate = (href: string) => {
    const samePage =
      new URL(href, window.location.href).pathname === window.location.pathname;
    if (!blockers.size || samePage) {
      go(href);
      return;
    }
    if (asking) return;
    asking = true;
    const asked = moves;
    void mayLeave().then((leaves) => {
      if (asked !== moves) return;
      asking = false;
      if (leaves) go(href);
    });
  };
  const block = (leave: () => boolean | Promise<boolean>) => {
    blockers.add(leave);
    return () => {
      blockers.delete(leave);
    };
  };
  const replace = (href: string) => {
    window.history.replaceState(null, '', href);
    window.dispatchEvent(new Event(event));
  };

  const isAppHref = (href: string) => {
    const url = new URL(href, window.location.href);
    return (
      url.origin === window.location.origin &&
      url.pathname.startsWith(base) &&
      ownsPath(relativePath(url.pathname))
    );
  };

  const onLinkClick =
    (href: string) => (event: { preventDefault(): void } & MouseEventLike) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button > 0
      ) {
        return;
      }
      event.preventDefault();
      navigate(href);
    };

  // LinkProvider's contract: an empty link the caller fills.
  const renderLink = (to: string) => (
    // eslint-disable-next-line jsx-a11y/anchor-has-content
    <a href={to} onClick={isAppHref(to) ? onLinkClick(to) : undefined} />
  );

  return {
    base,
    useRoute: () => useSyncExternalStore(subscribe, getRoute),
    useSearch: () => useSyncExternalStore(subscribe, getSearch),
    getRoute,
    href,
    navigate,
    replace,
    block,
    isAppHref,
    onLinkClick,
    renderLink,
  };
};
