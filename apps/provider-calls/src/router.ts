import { useEffect, useRef } from 'react';
import { createAppRouter } from 'waldur-shell';

/**
 * A History API router just big enough for this app's five flat pages: the
 * path picks the page, `?provider=` the provider. waldur-shell's createAppRouter;
 * swap it for react-router if the app grows nested routes or route-level
 * data loading.
 */
export type PageKey =
  'inbox' | 'requests' | 'team' | 'proposals' | 'awards' | 'demand';

const PAGE_KEYS: PageKey[] = [
  'inbox',
  'requests',
  'team',
  'proposals',
  'awards',
  'demand',
];

interface Route {
  page: PageKey;
  /** The object a detail page shows: `proposals/<uuid>/` opens a proposal. */
  id?: string;
  params: URLSearchParams;
}

const isPageKey = (segment?: string): segment is PageKey =>
  !!segment && PAGE_KEYS.includes(segment as PageKey);

const router = createAppRouter<Route>({
  appName: 'provider-calls',
  parse: (path, params) => {
    const [first, second] = path.split('/').filter(Boolean);
    const page = isPageKey(first) ? first : 'inbox';
    return { page, id: page === 'proposals' ? second : undefined, params };
  },
  // The app's own pages only: any other path under the base is the portal's.
  ownsPath: (path) => {
    const first = path.split('/').find(Boolean);
    return !first || isPageKey(first);
  },
});

const BASE = router.base; // '/' standalone, '/provider-calls/' under the portal

export const { useRoute, navigate, replace, renderLink } = router;

/** The URL of a page, keeping the selected provider unless `params` sets it. */
export const pageHref = (
  page: PageKey,
  params: Record<string, string | null | undefined> = {},
) => {
  const search = new URLSearchParams();
  const provider =
    'provider' in params
      ? params.provider
      : router.getRoute().params.get('provider');
  if (provider) {
    search.set('provider', provider);
  }
  Object.entries(params).forEach(([key, value]) => {
    if (key !== 'provider' && value) {
      search.set(key, value);
    }
  });
  const query = search.toString();
  return `${BASE}${page === 'inbox' ? '' : `${page}/`}${query ? `?${query}` : ''}`;
};

/**
 * The current URL with one query parameter set, everything else kept: the
 * page, a proposal's uuid, the other parameters and the hash.
 */
export const withParam = (
  key: string,
  value: string,
  href = window.location.href,
) => {
  const url = new URL(href);
  url.searchParams.set(key, value);
  return `${url.pathname}${url.search}${url.hash}`;
};

/** One proposal, as the offering team sees it; `section` scrolls to a part. */
export const proposalHref = (proposalUuid: string, section?: string | null) => {
  const provider = router.getRoute().params.get('provider');
  return `${BASE}proposals/${proposalUuid}/${provider ? `?provider=${provider}` : ''}${section ? `#${section}` : ''}`;
};

/** The id a hash names; null for none, or for a malformed escape (`#%E0`). */
export const sectionFromHash = (hash: string): string | null => {
  try {
    return decodeURIComponent(hash.slice(1)) || null;
  } catch {
    return null;
  }
};

/**
 * Scrolls to the element the URL's hash names once it is on the page. The
 * browser only tries on a full load, before the page's data has arrived, and
 * never on a client-side navigation, so a link to a section (an Inbox task's
 * step, say) would otherwise open at the top. Checked after every render
 * until the element appears; each hash is scrolled to once.
 */
export const useScrollToHash = () => {
  const done = useRef<string | null>(null);
  useEffect(() => {
    const id = sectionFromHash(window.location.hash);
    if (!id || done.current === id) {
      return;
    }
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ block: 'start' });
      done.current = id;
    }
  });
};
