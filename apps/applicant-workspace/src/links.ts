import { MyTask } from 'waldur-js-client';
import { createPortalLinks } from 'waldur-shell';

import { proposalHref } from './router';

/**
 * Links into the portal for what this app does not hold: a call's page, and
 * of a proposal the response to its reviews, released reports and the award
 * (waldur/waldur-homeport#923).
 */
export const portal = createPortalLinks('applicant-workspace');

/** The call's own page: its description, rounds and offerings. */
export const callUrl = (callUuid: string) =>
  portal.page(`/calls/${encodeURIComponent(callUuid)}/`);

/** The proposal in the portal, at one of its sections when given. The API's
 * values are encoded, so none can lead the link to another page of it. */
export const portalProposalUrl = (
  proposalUuid: string,
  section?: string | null,
) =>
  portal.page(
    `/proposals/${encodeURIComponent(proposalUuid)}/${section ? `#${encodeURIComponent(section)}` : ''}`,
  );

/** Whether a task waits for the user as a proposal's applicant, and not as
 * an expert, a reviewer or a member of the call's team. */
export const isApplicantTask = (task: MyTask) =>
  task.view === 'applicant' && Boolean(task.proposal_uuid);

/** Whether a task is done on the app's own page: the changes asked for. */
export const isDoneHere = (task: Pick<MyTask, 'needed'>) =>
  task.needed === 'submit_changes';

/** Where a task is done. */
export const taskUrl = (task: MyTask) =>
  isDoneHere(task)
    ? proposalHref(task.proposal_uuid)
    : portalProposalUrl(task.proposal_uuid, task.target_section);
