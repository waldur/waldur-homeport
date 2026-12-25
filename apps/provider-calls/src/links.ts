import { MyTask } from 'waldur-js-client';
import { createPortalLinks } from 'waldur-shell';

import { proposalHref } from './router';

/**
 * Links into the main portal for what this app leaves to it: the proposal
 * page an assessment is written on, reviews, offerings and orders.
 */
export const portal = createPortalLinks('provider-calls');

const portalPageUrl = portal.page;

/** The proposal as the offering team sees it, under its provider. */
export const offeringTeamProposalUrl = (
  providerUuid: string,
  proposalUuid: string,
  section?: string | null,
) =>
  portalPageUrl(
    `/providers/${providerUuid}/call-proposals/${proposalUuid}/${section ? `#${section}` : ''}`,
  );

export const providerOfferingRequestsUrl = (providerUuid: string) =>
  portalPageUrl(`/providers/${providerUuid}/offering-requests/`);

/** The offering as its provider manages it. */
export const providerOfferingUrl = (
  providerUuid: string,
  offeringUuid: string,
) =>
  portalPageUrl(
    `/providers/${providerUuid}/marketplace-provider-offering-details/${offeringUuid}/`,
  );

export const providerOrdersUrl = (providerUuid: string) =>
  portalPageUrl(`/providers/${providerUuid}/orders/`);

/** A resource as its provider manages it. */
export const providerResourceUrl = (
  providerUuid: string,
  resourceUuid: string,
) =>
  portalPageUrl(`/providers/${providerUuid}/resource-details/${resourceUuid}`);

export const publicCallUrl = (callUuid: string) =>
  portalPageUrl(`/calls/${callUuid}/`);

/**
 * Where a task opens, as the portal's MyTasksPage resolves it (getTaskTarget),
 * limited to the targets an offering team gets. Null for the rest; the
 * portal's own task list handles those.
 */
export const taskUrl = (task: MyTask): string | null => {
  switch (task.target) {
    case 'proposal':
      if (!task.proposal_uuid) {
        return null;
      }
      // The offering team's work opens on this app's proposal page.
      if (task.view === 'offering_team') {
        return proposalHref(task.proposal_uuid, task.target_section);
      }
      return portalPageUrl(
        `/proposals/${task.proposal_uuid}/${task.target_section ? `#${task.target_section}` : ''}`,
      );
    case 'review':
      return task.target_uuid
        ? portalPageUrl(`/proposal-review/${task.target_uuid}/`)
        : null;
    case 'offering_requests':
      return null; // answered here, on the Call invitations page
    default:
      return null;
  }
};

/** An order in the portal: its full details, comments and history. */
export const providerOrderUrl = (orderUuid: string) =>
  portalPageUrl(`/marketplace-order-details/${orderUuid}/`);
