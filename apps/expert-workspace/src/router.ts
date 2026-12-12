import { createAppRouter } from 'waldur-shell';

/**
 * The app's pages. Only Tasks so far: the proposal, report, panel and profile
 * pages come with the Expert workspace's later issues (see README.md).
 */
export type PageKey = 'tasks';

interface Route {
  page: PageKey;
}

const router = createAppRouter<Route>({
  appName: 'expert-workspace',
  parse: () => ({ page: 'tasks' }),
  // The app's own pages only: any other path under the base is the portal's.
  ownsPath: (path) => !path.split('/').some(Boolean),
});

export const { useRoute, replace, renderLink } = router;

/** The URL of one of the app's pages. */
export const pageHref = (page: PageKey) =>
  router.href(page === 'tasks' ? '' : `${page}/`);
