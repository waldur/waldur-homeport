import { MyTask } from 'waldur-js-client';
import { createPortalLinks } from 'waldur-shell';

/**
 * Links into the portal for what this app does not hold yet: a call's page,
 * and a proposal, until it is written here (waldur/waldur-homeport#920).
 */
export const portal = createPortalLinks('applicant-workspace');

/** The call's own page: its description, rounds and offerings. */
export const callUrl = (callUuid: string) =>
  portal.page(`/calls/${encodeURIComponent(callUuid)}/`);

/** The proposal, at one of its sections when given. The API's values are
 * encoded, so none can lead the link to another page of the portal. */
export const proposalUrl = (proposalUuid: string, section?: string | null) =>
  portal.page(
    `/proposals/${encodeURIComponent(proposalUuid)}/${section ? `#${encodeURIComponent(section)}` : ''}`,
  );

/** Whether a task waits for the user as a proposal's applicant, and not as
 * an expert, a reviewer or a member of the call's team. */
export const isApplicantTask = (task: MyTask) =>
  task.view === 'applicant' && Boolean(task.proposal_uuid);
