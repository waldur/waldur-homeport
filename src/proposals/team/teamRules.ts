import { User } from 'waldur-js-client';

import * as rules from 'waldur-proposals';

import { hasPermission } from '@/permissions/hasPermission';
import { getProposalRoles } from '@/permissions/utils';

type TeamUser = Pick<User, 'is_staff' | 'permissions'> &
  Partial<Pick<User, 'uuid'>>;

/** The portal's user as the shared rules read them. */
export const proposalViewer = (
  user: TeamUser | null | undefined,
): rules.ProposalViewer | undefined =>
  user
    ? {
        uuid: user.uuid,
        permissions: user.permissions,
        can: (permission, scope) =>
          Boolean(hasPermission(user, { permission, ...scope })),
        // Read when asked: the roles may load after the user.
        get proposalRoleNames() {
          return getProposalRoles().map((role) => role.name);
        },
      }
    : undefined;

/** A shared rule, asked of the portal's user. */
const forUser =
  <Args extends unknown[], Result>(
    rule: (viewer: rules.ProposalViewer, ...args: Args) => Result,
  ) =>
  (user: TeamUser | null | undefined, ...args: Args): Result =>
    rule(proposalViewer(user), ...args);

export const canEditProposal = forUser(rules.canEditProposal);
export const canSubmitProposal = forUser(rules.canSubmitProposal);
export const canWithdrawProposal = forUser(rules.canWithdrawProposal);
export const canManageProposalTeam = forUser(rules.canManageProposalTeam);
export const isOnProposalTeam = forUser(rules.isOnProposalTeam);
export const actsForApplicant = forUser(rules.actsForApplicant);
export const canChangeProposalRole = forUser(rules.canChangeProposalRole);
export const canRevokeProposalRow = forUser(rules.canRevokeProposalRow);
export const canRevokeAnyProposalRole = forUser(rules.canRevokeAnyProposalRole);
export const canInviteToProposal = forUser(rules.canInviteToProposal);
export const getGrantableProposalRoleNames = forUser(
  rules.getGrantableProposalRoleNames,
);
export { getRemoveDisabledReason, TEAM_EVENT_TYPES } from 'waldur-proposals';
