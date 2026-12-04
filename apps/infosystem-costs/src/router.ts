import { createAppRouter } from 'waldur-shell';

/**
 * The app's pages: the price calculator at its root (`?template=&customer=`),
 * the capacity forecast at `forecast/` (`?customer=`), and an environment's plan, `environments/<uuid>/plan/`, with its wizard at
 * `plan/new/` (`?step=`).
 */
type PageKey = 'calculator' | 'forecast' | 'plan' | 'plan-new';

interface Route {
  page: PageKey;
  /** The environment a plan page is about. */
  environmentUuid?: string;
  params: URLSearchParams;
}

/** The route a path under the app's base names. */
const parsePath = (path: string, params: URLSearchParams): Route => {
  const [first, uuid, section, sub] = path.split('/').filter(Boolean);
  if (first === 'environments' && uuid && section === 'plan') {
    return {
      page: sub === 'new' ? 'plan-new' : 'plan',
      environmentUuid: uuid,
      params,
    };
  }
  if (first === 'forecast') {
    return { page: 'forecast', params };
  }
  return { page: 'calculator', params };
};

const router = createAppRouter<Route>({
  appName: 'infosystem-costs',
  parse: parsePath,
});

export const { useRoute, navigate, renderLink } = router;

const withQuery = (path: string, query: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  const text = search.toString();
  return `${router.base}${path}${text ? `?${text}` : ''}`;
};

export const calculatorHref = (
  query: { template?: string; customer?: string } = {},
) => withQuery('', query);

export const forecastHref = (query: { customer?: string } = {}) =>
  withQuery('forecast/', query);

export const planHref = (environmentUuid: string) =>
  withQuery(`environments/${environmentUuid}/plan/`, {});

export const planWizardHref = (environmentUuid: string, step?: string) =>
  withQuery(`environments/${environmentUuid}/plan/new/`, { step });
