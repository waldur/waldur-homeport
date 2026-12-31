import { createAppRouter } from 'waldur-shell';

/** The app's pages: the user's own proposals, and the calls to apply to. */
export type PageKey = 'proposals' | 'calls';

const router = createAppRouter<{ page: PageKey }>({
  appName: 'applicant-workspace',
  parse: (path) => ({
    page: path.split('/').find(Boolean) === 'calls' ? 'calls' : 'proposals',
  }),
  // The app's own pages only: any other path under the base is the portal's.
  ownsPath: (path) => {
    const first = path.split('/').find(Boolean);
    return !first || first === 'calls';
  },
});

export const { useRoute, navigate, replace, renderLink } = router;

/** The URL of one of the app's pages. */
export const pageHref = (page: PageKey) =>
  router.href(page === 'proposals' ? '' : `${page}/`);
