import { createAppRouter } from 'waldur-shell';

/** The app's pages: the user's own proposals, and the calls to apply to. */
export type PageKey = 'proposals' | 'calls';

interface Route {
  page: PageKey;
  /** The proposal `proposals/<uuid>/` opens. */
  proposalUuid?: string;
}

const router = createAppRouter<Route>({
  appName: 'applicant-workspace',
  parse: (path) => {
    const [first, second] = path.split('/').filter(Boolean);
    return first === 'calls'
      ? { page: 'calls' }
      : {
          page: 'proposals',
          proposalUuid: first === 'proposals' ? second : undefined,
        };
  },
  // The app's own pages only: any other path under the base is the portal's.
  ownsPath: (path) => {
    const first = path.split('/').find(Boolean);
    return !first || first === 'calls' || first === 'proposals';
  },
});

export const { useRoute, navigate, replace, renderLink, block } = router;

/** The URL of one of the app's pages. */
export const pageHref = (page: PageKey) =>
  router.href(page === 'proposals' ? '' : `${page}/`);

/** One proposal: filled in while it is open for that, else read. */
export const proposalHref = (proposalUuid: string) =>
  router.href(`proposals/${encodeURIComponent(proposalUuid)}/`);
