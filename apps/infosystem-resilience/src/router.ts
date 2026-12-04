import { createAppRouter, useAppUrlTab } from 'waldur-shell';

/**
 * The app's pages: an organization's start page (`org/<uuid>/`), an
 * environment's resilience and its disaster recovery
 * (`?tab=&steps_tab=&operation=`), and an organization's DR settings.
 */
type PageKey = 'home' | 'resilience' | 'dr' | 'settings';

interface Route {
  page: PageKey;
  environmentUuid?: string;
  customerUuid?: string;
  params: URLSearchParams;
}

const parsePath = (path: string, params: URLSearchParams): Route => {
  const [first, uuid, section] = path.split('/').filter(Boolean);
  if (first === 'environments' && uuid) {
    return {
      page: section === 'resilience' ? 'resilience' : 'dr',
      environmentUuid: uuid,
      params,
    };
  }
  if (first === 'org' && uuid && section === 'settings') {
    return { page: 'settings', customerUuid: uuid, params };
  }
  if (first === 'org' && uuid) {
    return { page: 'home', customerUuid: uuid, params };
  }
  return { page: 'home', params };
};

const router = createAppRouter<Route>({
  appName: 'infosystem-resilience',
  parse: parsePath,
});

export const { useRoute, navigate, renderLink: renderAppLink } = router;

const withQuery = (path: string, query: Record<string, unknown> = {}) => {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value) search.set(key, String(value));
  });
  const text = search.toString();
  return `${router.base}${path}${text ? `?${text}` : ''}`;
};

export const homeHref = (customerUuid: string) =>
  withQuery(`org/${customerUuid}/`);

export const resilienceHref = (environmentUuid: string) =>
  withQuery(`environments/${environmentUuid}/resilience/`);

export const drHref = (
  environmentUuid: string,
  query: { tab?: string; steps_tab?: string; operation?: string } = {},
) => withQuery(`environments/${environmentUuid}/dr/`, query);

export const settingsHref = (customerUuid: string) =>
  withQuery(`org/${customerUuid}/settings/`);

/** The open tab of a Tabs bar, kept in a query param, as in the portal. */
export const useUrlTab = (
  tabs: ReadonlyArray<{ key: string }>,
  param: string,
) => useAppUrlTab(router, tabs, param);
