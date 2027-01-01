import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  proposalProposalsListUsersList,
  UserRoleDetails,
} from 'waldur-js-client';

import { invalidateProposalCanSubmit } from '../draft/useProposalCanSubmit';
import { callManagerLabel, proposalManagerLabel } from '../roleNames';

import { proposalManagersKey } from './proposalManagers';
import {
  canInviteToProposal,
  canManageProposalTeam,
  canOverseeProposal,
  canRevokeAnyProposalRole,
  canRevokeProposalRow,
  getGrantableProposalRoleNames,
  getRemoveDisabledReason,
  isOnProposalTeam,
  PROPOSAL_MANAGER_ROLE,
  ProposalViewer,
} from './teamRules';

/**
 * How many active proposal managers the proposal has, up to two: enough to
 * tell whether removing one would leave it without any.
 */
const useProposalManagerCount = (proposal: Proposal | undefined) =>
  useQuery({
    queryKey: proposalManagersKey(proposal?.uuid),
    queryFn: () =>
      proposalProposalsListUsersList({
        path: { uuid: proposal.uuid },
        query: { role: [PROPOSAL_MANAGER_ROLE], page_size: 2 },
      }).then((response) => response.data.length),
    enabled: Boolean(proposal?.uuid),
    refetchOnWindowFocus: false,
    // Not everyone who reads the proposal reads its team; a 403 here leaves
    // the count unknown rather than leaving the page.
    meta: { skipGlobalErrorRedirect: true },
  }).data;

type TeamRow = Pick<UserRoleDetails, 'user_uuid' | 'role_name'>;

interface ProposalTeamRulesOptions {
  /** Editing waits until the viewer, off the team, unlocks it. */
  locked?: boolean;
  /** Why the team cannot change at all: its call is archived, say. */
  readOnlyReason?: string;
  /** On a call with one proposal manager: the viewer may have handed the
   * proposal over, so what they may do is to be read again. Keep it stable. */
  onHandOver?(): void;
}

/**
 * Everything a proposal team panel needs to know about the viewer's rights on
 * the team, in one place for the draft form and the proposal detail. Returns
 * undefined for a team that is not a proposal's.
 */
export const useProposalTeamRules = (
  user: ProposalViewer | null | undefined,
  proposal: Proposal | undefined,
  { locked, readOnlyReason, onHandOver }: ProposalTeamRulesOptions = {},
) => {
  const queryClient = useQueryClient();
  const managerCount = useProposalManagerCount(proposal);

  const proposalUuid = proposal?.uuid;
  const singleManager = proposal?.call_single_proposal_manager;
  // Called after a member was added or removed: whether the proposal may be
  // submitted (it needs a manager) and who is its last manager may change.
  const onTeamChange = useCallback(() => {
    if (!proposalUuid) return;
    invalidateProposalCanSubmit(queryClient, proposalUuid);
    queryClient.invalidateQueries({
      queryKey: proposalManagersKey(proposalUuid),
    });
    // The change may have handed the proposal over, and with it taken the
    // manager role and the applicant's rights from the viewer.
    if (singleManager) {
      queryClient.invalidateQueries({ queryKey: ['Proposal', proposalUuid] });
      onHandOver?.();
    }
  }, [queryClient, proposalUuid, singleManager, onHandOver]);

  const canRemoveRow = useCallback(
    (row: TeamRow) => canRevokeProposalRow(user, proposal, row),
    [user, proposal],
  );
  const getRemoveReason = useCallback(
    (row: TeamRow) => getRemoveDisabledReason(row, managerCount, singleManager),
    [managerCount, singleManager],
  );

  return useMemo(() => {
    if (!proposal) {
      return undefined;
    }
    // Locked until the viewer, off the team, unlocks editing -- or for
    // good while its call is archived, say: the team reads as it is, and nobody
    // is added, invited or removed meanwhile.
    if (locked || readOnlyReason) {
      return {
        grantableRoles: [],
        dropdown: null,
        canManageTeam: false,
        canOversee: canOverseeProposal(user, proposal),
        readOnly: true,
        canRemoveRow: () => false,
        getRemoveDisabledReason: getRemoveReason,
        teamNote:
          readOnlyReason ??
          translate(
            'Read-only until you unlock editing at the top of the page.',
          ),
        onTeamChange,
      };
    }
    const grantableRoles = getGrantableProposalRoleNames(user, proposal);
    const canChangeTeam = grantableRoles.length > 0;
    const teamNote =
      canChangeTeam || !isOnProposalTeam(user, proposal)
        ? null
        : proposal.state === 'draft'
          ? translate('Only the {manager} can change the proposal team.', {
              manager: proposalManagerLabel(),
            })
          : proposal.state === 'accepted'
            ? translate(
                'The team is settled once the award is accepted: manage the people on the awarded project instead.',
              )
            : translate(
                'The team is fixed after submission; the {manager} can change it.',
                { manager: callManagerLabel() },
              );
    return {
      grantableRoles,
      /** Add member and invite: offered when any role may be granted. */
      dropdown: canChangeTeam
        ? {
            roles: grantableRoles,
            canAddUser: true,
            canInvite: canInviteToProposal(user, proposal),
          }
        : null,
      /** Invitations and the change log: those who manage the team. */
      canManageTeam: canManageProposalTeam(user, proposal),
      canOversee: canOverseeProposal(user, proposal),
      readOnly: !canRevokeAnyProposalRole(user, proposal),
      canRemoveRow,
      getRemoveDisabledReason: getRemoveReason,
      teamNote,
      onTeamChange,
    };
  }, [
    user,
    proposal,
    locked,
    readOnlyReason,
    canRemoveRow,
    getRemoveReason,
    onTeamChange,
  ]);
};
