import { MyTask } from 'waldur-js-client';
import { createPortalLinks } from 'waldur-shell';

/**
 * Links into the portal for what this app does not hold yet: a review's
 * form, a round report, the reviewer profile. Each moves into the app with
 * its own issue, and its link here with it.
 */
export const portal = createPortalLinks('expert-workspace');

/** The portal's Reviews pages: every task, each kind on its own tab. */
export const portalReviewsUrl = () => portal.page('/reviews/');

/** The user's reviewer profile: expertise, ORCID, publications. */
export const portalReviewerProfileUrl = () =>
  portal.page('/profile/manage/?tab=reviewer-profile');

/**
 * Where a report task is written, as the portal's task list opens it: the
 * proposal page at the task's section, or the review form. Null for a task
 * that opens nowhere in particular. The API's values are encoded, so none
 * can lead the link to another page of the portal.
 */
export const reportTaskUrl = (task: MyTask): string | null => {
  if (task.target === 'review') {
    return task.target_uuid
      ? portal.page(`/proposal-review/${encodeURIComponent(task.target_uuid)}/`)
      : null;
  }
  if (task.target === 'round_report') {
    return task.target_uuid
      ? portal.page(`/round-reports/${encodeURIComponent(task.target_uuid)}/`)
      : null;
  }
  if (task.target === 'proposal' && task.proposal_uuid) {
    return portal.page(
      `/proposals/${encodeURIComponent(task.proposal_uuid)}/${task.target_section ? `#${encodeURIComponent(task.target_section)}` : ''}`,
    );
  }
  return null;
};

/**
 * Whether a report task is written in this app: a contribution to one of
 * the proposal's steps as a whole, or one handed to the user to take over
 * or to approve, which the proposal's report panel holds. A review, a round report, a
 * step to complete and an offering's assessment are still the portal's.
 */
export const isWrittenHere = (task: MyTask) =>
  ['contribute', 'accept_delegation', 'approve'].includes(task.needed) &&
  task.target === 'proposal' &&
  Boolean(task.proposal_uuid) &&
  !task.offering_uuid;
