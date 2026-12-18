import { createAppRouter } from 'waldur-shell';

/**
 * The app's pages: Tasks, the proposals the user's roles open (My
 * proposals) and one proposal. The report, panel and profile pages come
 * with the Expert workspace's later issues (see README.md).
 */
export type PageKey = 'tasks' | 'proposals';

interface Route {
  page: PageKey;
  /** The proposal `proposals/<uuid>/` opens. */
  proposalUuid?: string;
}

const router = createAppRouter<Route>({
  appName: 'expert-workspace',
  parse: (path) => {
    const [first, second] = path.split('/').filter(Boolean);
    if (first === 'proposals') {
      return { page: 'proposals', proposalUuid: second };
    }
    return { page: 'tasks' };
  },
  // The app's own pages only: any other path under the base is the portal's.
  ownsPath: (path) => {
    const first = path.split('/').find(Boolean);
    return !first || first === 'proposals';
  },
});

export const { useRoute, navigate, replace, renderLink } = router;

/** The URL of one of the app's pages. */
export const pageHref = (page: PageKey) =>
  router.href(page === 'tasks' ? '' : `${page}/`);

/** One proposal, as the expert reads it. */
export const proposalHref = (proposalUuid: string) =>
  router.href(`proposals/${encodeURIComponent(proposalUuid)}/`);
