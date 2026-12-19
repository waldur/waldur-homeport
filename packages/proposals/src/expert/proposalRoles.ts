import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  ProposalRoleAssignment,
  proposalRoleAssignmentsList,
} from 'waldur-js-client';

import { myEvaluatorRolesFilter } from './queries';

/**
 * Whether an evaluator role opens its proposal to its holder now: held, not
 * waiting for a signed expert contract (on a call that requires one) or for
 * the conflict-of-interest confirmation, and with no conflict standing. The
 * backend decides the same (`proposal_roles._effective`); this only tells the
 * lists apart before asking it.
 */
export const isRoleInEffect = (role: ProposalRoleAssignment) =>
  role.is_active !== false &&
  !role.revoked_at &&
  !role.awaits_expert_contract &&
  !role.awaits_coi_confirmation &&
  !role.has_standing_conflict;

/** The user's evaluator roles held now, on any proposal or on one. */
export const fetchMyEvaluatorRoles = (
  userUuid: string,
  proposalUuid?: string,
): Promise<ProposalRoleAssignment[]> =>
  getAllPages((page) =>
    proposalRoleAssignmentsList({
      query: {
        ...myEvaluatorRolesFilter(userUuid),
        ...(proposalUuid ? { proposal_uuid: proposalUuid } : {}),
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  );

/** The proposals the user's evaluator roles open to them now. */
export const fetchMyRolesInEffect = (
  userUuid: string,
): Promise<ProposalRoleAssignment[]> =>
  fetchMyEvaluatorRoles(userUuid).then((roles) => roles.filter(isRoleInEffect));
