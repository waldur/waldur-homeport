import { createAppRouter } from 'waldur-shell';

import { reportCardId } from './report/reportSteps';

/**
 * The app's pages: Tasks, the proposals the user's roles open (My
 * proposals), one proposal, the expert's profile and availability, and
 * the panels the user chairs.
 */
export type PageKey = 'tasks' | 'proposals' | 'profile' | 'panels';

interface Route {
  page: PageKey;
  /** The proposal `proposals/<uuid>/` opens. */
  proposalUuid?: string;
  /** The round and panel `panels/<round>/<panel>/` opens. */
  roundUuid?: string;
  panelUuid?: string;
}

const router = createAppRouter<Route>({
  appName: 'expert-workspace',
  parse: (path) => {
    const [first, second, third] = path.split('/').filter(Boolean);
    if (first === 'proposals') {
      return { page: 'proposals', proposalUuid: second };
    }
    if (first === 'profile') {
      return { page: 'profile' };
    }
    if (first === 'panels') {
      return { page: 'panels', roundUuid: second, panelUuid: third };
    }
    return { page: 'tasks' };
  },
  // The app's own pages only: any other path under the base is the portal's.
  ownsPath: (path) => {
    const first = path.split('/').find(Boolean);
    return (
      !first ||
      first === 'proposals' ||
      first === 'profile' ||
      first === 'panels'
    );
  },
});

export const { useRoute, navigate, replace, renderLink, block } = router;

/** The URL of one of the app's pages. */
export const pageHref = (page: PageKey) =>
  router.href(page === 'tasks' ? '' : `${page}/`);

/** A panel the user chairs, in one round: its proposals and their picks. */
export const panelHref = (roundUuid: string, panelUuid: string) =>
  router.href(
    `panels/${encodeURIComponent(roundUuid)}/${encodeURIComponent(panelUuid)}/`,
  );

/** One proposal, as the expert reads it. */
export const proposalHref = (proposalUuid: string) =>
  router.href(`proposals/${encodeURIComponent(proposalUuid)}/`);

/**
 * A report the expert writes, in its panel beside the proposal, which the
 * panel scrolls to: the contribution's, or the step's first, named by its
 * call step.
 */
export const reportHref = (
  proposalUuid: string,
  callStepUuid?: string | null,
  contributionUuid?: string,
) =>
  proposalHref(proposalUuid) +
  (callStepUuid
    ? `#${encodeURIComponent(reportCardId(callStepUuid, contributionUuid))}`
    : '');
