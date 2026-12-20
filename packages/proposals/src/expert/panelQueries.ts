import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  CallProposalRole,
  ExpertAvailability,
  PanelAssignmentSummary,
  Proposal,
  proposalExpertAvailabilityList,
  proposalProposalsList,
  proposalProposalsRevokeRoleAssignment,
  proposalProposalsRoleAssignmentCandidatesList,
  proposalProposalsRoleAssignmentsList,
  proposalProposalsRoleAssignmentsSet,
  proposalProposalsSetRoleLead,
  proposalProtectedCallsAssignmentSummaryRetrieve,
  proposalProtectedCallsProposalRolesList,
  ProposalRoleAssignment,
  ProposalRoleCandidate,
} from 'waldur-js-client';
import { formatErrorResponse } from 'waldur-notifications';

import { PickPlan } from './rapporteurPicks';

/**
 * What a domain panel chair reads to pick their panel's rapporteurs, for
 * the Expert workspace and, when it wants them, the portal.
 */

/**
 * The user's own availability rows: one per coming round of a call they
 * sit on a panel of, with the panels, the chaired ones marked
 * (`chairedPanels`).
 */
export const fetchMyAvailability = (): Promise<ExpertAvailability[]> =>
  getAllPages((page) =>
    proposalExpertAvailabilityList({
      query: { page, page_size: MAX_PAGE_SIZE },
    }),
  );

/** The proposals of a round routed to one panel. */
export const fetchPanelProposals = (
  roundUuid: string,
  panelUuid: string,
): Promise<Proposal[]> =>
  getAllPages((page) =>
    proposalProposalsList({
      query: {
        round_uuid: roundUuid,
        panel_uuid: panelUuid,
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  );

/**
 * Who holds the panel-based evaluator roles on the panel's proposals of a
 * round, each expert's load, and the proposals still short of a holder or
 * a lead. A chair reads their own panel only, under a signed expert
 * contract on a call requiring one.
 */
export const fetchPanelAssignmentSummary = (
  callUuid: string,
  roundUuid: string,
  panelUuid: string,
): Promise<PanelAssignmentSummary> =>
  proposalProtectedCallsAssignmentSummaryRetrieve({
    path: { uuid: callUuid },
    query: { round_uuid: roundUuid, panel_uuid: panelUuid },
  }).then((response) => response.data);

/**
 * The call's evaluator roles held by members of the proposal's panel: the
 * rapporteurs a panel chair picks.
 */
export const fetchPanelMemberRoles = (
  callUuid: string,
): Promise<CallProposalRole[]> =>
  proposalProtectedCallsProposalRolesList({ path: { uuid: callUuid } }).then(
    (response) =>
      (response.data ?? []).filter(
        (role) => role.eligible_from === 'panel:member',
      ),
  );

/**
 * Who holds the call's evaluator roles on a proposal, the revoked ones and
 * the rejected picks included: a rejected pick says why to the chair.
 */
export const fetchProposalRoleHistory = (
  proposalUuid: string,
): Promise<ProposalRoleAssignment[]> =>
  proposalProposalsRoleAssignmentsList({
    path: { uuid: proposalUuid },
    query: { include_revoked: true },
  }).then((response) => response.data ?? []);

/**
 * The experts who may hold a role on a proposal -- for a panel member's
 * role, the panel's members, or its available ones where the call asks for
 * availability -- each with their load in the round.
 */
export const fetchRoleCandidates = (
  proposalUuid: string,
  roleUuid: string,
): Promise<ProposalRoleCandidate[]> =>
  proposalProposalsRoleAssignmentCandidatesList({
    path: { uuid: proposalUuid },
    query: { role_uuid: roleUuid },
  }).then((response) => response.data ?? []);

/**
 * Carries out a pick (`planPick`): withdraws the chair's earlier pick it
 * replaces, then makes the candidate the lead or assigns them. Not atomic:
 * when the earlier pick is withdrawn and the new one refused, the error says
 * both, as the slot is then empty for the chair to pick again.
 */
export const executePickPlan = async ({
  proposalUuid,
  roleUuid,
  candidateUuid,
  plan,
}: {
  proposalUuid: string;
  roleUuid: string;
  candidateUuid: string;
  plan: PickPlan;
}) => {
  if (plan.refusal) throw new Error(plan.refusal);
  if (plan.revoke) {
    await proposalProposalsRevokeRoleAssignment({
      path: { uuid: proposalUuid },
      body: { assignment_uuid: plan.revoke.uuid },
    });
  }
  try {
    if (plan.setLead) {
      await proposalProposalsSetRoleLead({
        path: { uuid: proposalUuid },
        body: { assignment_uuid: plan.setLead.uuid },
      });
    } else if (plan.assign) {
      await proposalProposalsRoleAssignmentsSet({
        path: { uuid: proposalUuid },
        body: {
          role_uuid: roleUuid,
          user_uuid: candidateUuid,
          is_lead: plan.assign.isLead,
        },
      });
    }
  } catch (error) {
    if (!plan.revoke) throw error;
    throw new Error(
      translate(
        'Your earlier pick of {name} was withdrawn, but the new pick was refused: {reason}',
        {
          name: plan.revoke.user_full_name,
          reason: formatErrorResponse(error),
        },
      ),
    );
  }
};
