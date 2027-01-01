import { translate } from 'waldur-i18n-runtime';
import { Proposal, UserRoleDetails } from 'waldur-js-client';

import { isPartEditable } from '../draft/changeRequests';
import { proposalManagerLabel } from '../roleNames';

/** The roles on a proposal the rules name, and the permissions they ask for. */
export const PROPOSAL_MANAGER_ROLE = 'PROPOSAL.MANAGER';
const PROPOSAL_ADMIN_ROLE = 'PROPOSAL.ADMIN';
const UPDATE_CALL = 'CALL.UPDATE';
const UPDATE_PROPOSAL = 'PROPOSAL.UPDATE';
const MANAGE_PROPOSAL = 'PROPOSAL.MANAGE';
const DELETE_PROPOSAL_PERMISSION = 'PROPOSAL.DELETE_PERMISSION';

/**
 * Who looks at the proposal. Each frontend reads the signed-in user and what
 * their roles allow its own way, and hands the rules the outcome.
 */
export interface ProposalViewer {
  uuid?: string;
  /** The roles they hold. */
  permissions?: ReadonlyArray<{
    scope_type?: string;
    scope_uuid?: string;
    role_name?: string;
  }> | null;
  /** Whether one of their roles on `scopeId` (a call or a proposal), or on the
   * managing organisation `callOrganizerId`, allows it. Always for staff. */
  can(
    permission: string,
    scope: { scopeId?: string; callOrganizerId?: string },
  ): boolean;
  /** The proposal roles in use on this deployment, in catalogue order. */
  proposalRoleNames: string[];
}

type TeamProposal = Pick<
  Proposal,
  | 'uuid'
  | 'state'
  | 'call_uuid'
  | 'call_managing_organisation_uuid'
  | 'created_by_uuid'
> &
  Partial<Pick<Proposal, 'open_change_requests'>>;

type TeamChange = 'grant' | 'revoke';

/**
 * Roles that only the proposal's managers, those overseeing its call and
 * staff may grant or revoke: the manager role itself and the administrator
 * role, which edits the proposal.
 */
const ROLES_MANAGED_BY_MANAGERS = [PROPOSAL_MANAGER_ROLE, PROPOSAL_ADMIN_ROLE];

/** Events shown in a team's change log. On a proposal the backend marks
 * those made after submission in their context and message. */
export const TEAM_EVENT_TYPES = [
  'role_granted',
  'role_revoked',
  'role_updated',
];

/** Staff (through `can`), or whoever may update the proposal's
 * call: a call manager on the call or a call organiser on its managing
 * organisation. */
export const canOverseeProposal = (
  user: ProposalViewer,
  proposal: Pick<TeamProposal, 'call_uuid' | 'call_managing_organisation_uuid'>,
): boolean =>
  Boolean(user && proposal) &&
  user.can(UPDATE_CALL, {
    scopeId: proposal.call_uuid,
    callOrganizerId: proposal.call_managing_organisation_uuid,
  });

const holdsProposalRole = (
  user: ProposalViewer,
  proposal: Pick<TeamProposal, 'uuid'>,
  roleName?: string,
) =>
  Boolean(
    user?.permissions?.some(
      (permission) =>
        permission.scope_type === 'proposal' &&
        permission.scope_uuid === proposal.uuid &&
        (!roleName || permission.role_name === roleName),
    ),
  );

// The backend admits the proposal's creator alongside the permission holders
// (and staff, whom `can` already lets through).
const holdsOnProposal = (
  user: ProposalViewer,
  proposal: TeamProposal,
  permission: string,
) =>
  (Boolean(user?.uuid) && user.uuid === proposal.created_by_uuid) ||
  user.can(permission, { scopeId: proposal.uuid });

/**
 * Edit the proposal's content (details, requested resources, documents,
 * checklist answers): what the backend saves on PROPOSAL.UPDATE, held by its
 * managers and administrators, plus its creator and staff.
 */
export const canEditProposal = (user: ProposalViewer, proposal: TeamProposal) =>
  Boolean(user && proposal) && holdsOnProposal(user, proposal, UPDATE_PROPOSAL);

/** Submit the proposal: PROPOSAL.MANAGE (its managers), its creator and
 * staff. Submitting saves the form first, so it takes edit rights too; an
 * administrator edits but leaves submitting to a manager. */
export const canSubmitProposal = (
  user: ProposalViewer,
  proposal: TeamProposal,
) =>
  canEditProposal(user, proposal) &&
  holdsOnProposal(user, proposal, MANAGE_PROPOSAL);

/** Withdraw the proposal: its managers (PROPOSAL.MANAGE) and its creator,
 * as the backend allows -- not only the creator. Staff withdraw it, if
 * ever, from no page of theirs: they are not on the team. */
export const canWithdrawProposal = (
  user: ProposalViewer,
  proposal: TeamProposal,
) =>
  Boolean(user && proposal) &&
  isOnProposalTeam(user, proposal) &&
  holdsOnProposal(user, proposal, MANAGE_PROPOSAL);

/** Manage the team at all (its invitations and change log included): its
 * managers (PROPOSAL.MANAGE), those overseeing the call, and staff. */
export const canManageProposalTeam = (
  user: ProposalViewer,
  proposal: TeamProposal,
) =>
  Boolean(user && proposal) &&
  (canOverseeProposal(user, proposal) ||
    user.can(MANAGE_PROPOSAL, { scopeId: proposal.uuid }));

/** Whether the user is on the applicant side of the proposal: its creator
 * or the holder of any role on it. */
export const isOnProposalTeam = (
  user: ProposalViewer,
  proposal: Pick<TeamProposal, 'uuid' | 'created_by_uuid'>,
) =>
  Boolean(user && proposal) &&
  (user.uuid === proposal.created_by_uuid || holdsProposalRole(user, proposal));

/** Act for the applicant -- answer the award, ask for an extension, submit
 * the changes asked, call off the team's own run: any of the proposal's
 * current managers, as the backend's acts_for_applicant. The other members
 * of the team, and its creator once no longer a manager, only read. */
export const actsForApplicant = (
  user: ProposalViewer,
  proposal: Pick<TeamProposal, 'uuid'>,
): boolean =>
  Boolean(user && proposal) &&
  holdsProposalRole(user, proposal, PROPOSAL_MANAGER_ROLE);

/**
 * Mirrors the backend's team rules for a proposal:
 * - staff and those overseeing its call (call managers, call organisers)
 *   may change any proposal role at any time;
 * - while it is a draft, its managers may change any role; the manager and
 *   administrator roles are reserved to them, while other roles also follow
 *   the team permission;
 * - once submitted, the team is fixed for the applicant, unless an open
 *   request for changes unlocks it;
 * - once the award is accepted, it is settled for everyone, staff and
 *   overseers included: the people are managed on the awarded project.
 */
export const canChangeProposalRole = (
  user: ProposalViewer,
  proposal: TeamProposal,
  roleName: string,
  change: TeamChange,
): boolean => {
  if (!user || !proposal || proposal.state === 'accepted') {
    return false;
  }
  // Staff pass as overseers: `can` lets them through.
  if (canOverseeProposal(user, proposal)) {
    return true;
  }
  if (!isPartEditable(proposal, 'team')) {
    return false;
  }
  if (holdsProposalRole(user, proposal, PROPOSAL_MANAGER_ROLE)) {
    return true;
  }
  if (ROLES_MANAGED_BY_MANAGERS.includes(roleName)) {
    return false;
  }
  return user.can(
    change === 'grant' ? MANAGE_PROPOSAL : DELETE_PROPOSAL_PERMISSION,
    { scopeId: proposal.uuid },
  );
};

/** As `canChangeProposalRole` for one team row. Nobody, staff included,
 * changes their own role on a proposal. */
export const canRevokeProposalRow = (
  user: ProposalViewer,
  proposal: TeamProposal,
  row: Pick<UserRoleDetails, 'user_uuid' | 'role_name'>,
): boolean =>
  Boolean(row?.user_uuid) &&
  row.user_uuid !== user?.uuid &&
  canChangeProposalRole(user, proposal, row.role_name, 'revoke');

/** Proposal roles the user may grant on this proposal, in catalogue order. */
export const getGrantableProposalRoleNames = (
  user: ProposalViewer,
  proposal: TeamProposal,
): string[] =>
  (user?.proposalRoleNames ?? []).filter((roleName) =>
    canChangeProposalRole(user, proposal, roleName, 'grant'),
  );

/** Whether any row of the team may be revoked by the user. */
export const canRevokeAnyProposalRole = (
  user: ProposalViewer,
  proposal: TeamProposal,
): boolean =>
  (user?.proposalRoleNames ?? []).some((roleName) =>
    canChangeProposalRole(user, proposal, roleName, 'revoke'),
  );

/** Invite someone by mail: staff and those overseeing the call until the
 * award is accepted, the team permission while the proposal is a draft. */
export const canInviteToProposal = (
  user: ProposalViewer,
  proposal: TeamProposal,
): boolean =>
  Boolean(user && proposal) &&
  proposal.state !== 'accepted' &&
  (canOverseeProposal(user, proposal) ||
    (proposal.state === 'draft' &&
      user.can(MANAGE_PROPOSAL, { scopeId: proposal.uuid })));

/**
 * Why a row the user may otherwise revoke cannot be removed: a proposal keeps
 * at least one proposal manager, whoever asks. `managerCount` is the number of
 * active proposal managers, undefined while unknown; `singleManager` whether
 * the call keeps one, so that granting the role hands the proposal over.
 */
export const getRemoveDisabledReason = (
  row: Pick<UserRoleDetails, 'role_name'>,
  managerCount: number | undefined,
  singleManager?: boolean,
): string | undefined =>
  row?.role_name === PROPOSAL_MANAGER_ROLE &&
  managerCount !== undefined &&
  managerCount <= 1
    ? singleManager
      ? translate(
          'A proposal of this call has one {role}. Give the role to someone else to hand the proposal over.',
          { role: proposalManagerLabel() },
        )
      : translate(
          'A proposal must keep at least one {role}. Grant the role to someone else first.',
          { role: proposalManagerLabel() },
        )
    : undefined;
