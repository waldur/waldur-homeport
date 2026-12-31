import { FC, ReactNode, useCallback, useMemo, useRef } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  Invitation,
  Proposal,
  proposalProposalsListUsersList,
  userInvitationsList,
  UserRoleDetails,
} from 'waldur-js-client';
import { TeamRole } from 'waldur-projects';
import { createFetcher, EmbeddedTabs, useTable } from 'waldur-table';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
} from 'waldur-ui';

import {
  AddProposalMemberMenu,
  InviteToProposal,
} from './AddProposalMemberMenu';
import { TeamInvitationsList } from './TeamInvitationsList';
import { TeamMembersList, TeamMembersListProps } from './TeamMembersList';
import { useProposalTeamRules } from './useProposalTeamRules';

export interface ProposalTeamSectionProps {
  id?: string;
  title: string | null;
  proposal: Proposal;
  /** What the viewer may do with the team: `useProposalTeamRules`. */
  rules: NonNullable<ReturnType<typeof useProposalTeamRules>>;
  /** Shows the members alone, as to a reviewer. */
  readOnly?: boolean;
  /** Called with the members whenever they load. */
  onMembersLoad?(members: UserRoleDetails[]): void;
  /** Called after a member was added or removed. */
  onMembersChange?(): void;
  /** `TeamTable` with the frontend's roles. */
  MembersTable: TeamMembersListProps['Table'];
  /** The deployment's roles. */
  roles: TeamRole[];
  /** Asks why a role is granted, and shows it in the list. */
  showGrantReason?: boolean;
  /** Opens the frontend's `InviteDialog`. */
  openInviteDialog(invite: InviteToProposal): void;
  /** An invitation's role, in place of its badge alone. */
  renderInvitationRole?: (row: Invitation) => ReactNode;
  /** Offers Delete on an invitation too: staff only. */
  canDeleteInvitations?: boolean;
  /** What the deployment adds below the message of every mail. */
  mailFooter?: string;
  /** Who changed the team and when, as a tab of its own, for those who manage
   * the team. */
  changes?: ReactNode;
  /** In the card's header where nobody can be added. */
  readOnlyActions?: ReactNode;
  /** About the whole team, below the lists. */
  comments?: ReactNode;
}

// No row opens. Said with one stable function: without it the table makes a
// new one on every render, which redraws every row at each keystroke in the
// draft form.
const neverExpandable = () => false;

/** A proposal's team: its members, who was invited, and adding, inviting and
 * removing them, as far as the viewer may. */
export const ProposalTeamSection: FC<ProposalTeamSectionProps> = ({
  id,
  title,
  proposal,
  rules,
  readOnly,
  onMembersLoad,
  onMembersChange,
  MembersTable,
  roles,
  showGrantReason,
  openInviteDialog,
  renderInvitationRole,
  canDeleteInvitations,
  mailFooter,
  changes,
  readOnlyActions,
  comments,
}) => {
  // useTableQuery runs onFetch in an effect keyed on the callback, so an
  // inline function would run it on every render (every keystroke in the
  // draft form). The latest handler is kept in a ref behind a stable callback.
  const onMembersLoadRef = useRef(onMembersLoad);
  onMembersLoadRef.current = onMembersLoad;
  const onUsersFetch = useCallback(
    (rows: UserRoleDetails[]) => onMembersLoadRef.current?.(rows),
    [],
  );
  const usersTable = useTable({
    table: `UserList${title}`,
    fetchData: createFetcher(proposalProposalsListUsersList, {
      path: { uuid: proposal.uuid },
    }),
    onFetch: onUsersFetch,
  });

  const invitationsFilter = useMemo(
    () => ({ scope: proposal.url }),
    [proposal.url],
  );
  const invitationsTable = useTable({
    table: `UserInvitations${title}`,
    fetchData: createFetcher(userInvitationsList),
    queryField: 'email',
    filter: invitationsFilter,
  });

  // After a member was added or removed, not on every reload of the table
  // (paging, search): the team change may decide whether the proposal can be
  // submitted.
  const fetchUsers = usersTable.fetch;
  const fetchInvitations = invitationsTable.fetch;
  const { onTeamChange } = rules;
  const singleManager = proposal.call_single_proposal_manager;
  const refetchUsers = useCallback(() => {
    fetchUsers();
    onTeamChange();
    // Handing the proposal over cancels its open manager invitations.
    if (singleManager) {
      fetchInvitations();
    }
    onMembersChange?.();
  }, [
    fetchUsers,
    onTeamChange,
    singleManager,
    fetchInvitations,
    onMembersChange,
  ]);

  // Invitations and the change log are for those who manage the team; the
  // backend denies them to reviewers.
  const showManagementTabs = !readOnly && rules.canManageTeam;

  return (
    <Card bordered id={id}>
      <CardHeader className="pt-3 pb-1.5">
        <CardTitle as="div">
          <h3>{title}</h3>
        </CardTitle>
        <CardToolbar className="gap-3">
          {!readOnly && rules.dropdown ? (
            <AddProposalMemberMenu
              proposal={proposal}
              roles={rules.dropdown.roles}
              canInvite={rules.dropdown.canInvite}
              openInviteDialog={openInviteDialog}
              deploymentRoles={roles}
              asksReason={showGrantReason}
              refetchUsers={refetchUsers}
              refetchInvitations={fetchInvitations}
            />
          ) : (
            readOnlyActions
          )}
        </CardToolbar>
      </CardHeader>
      <CardContent className="pt-0">
        <EmbeddedTabs
          defaultValue="users"
          className="min-h-[175px]"
          tabs={[
            {
              key: 'users',
              title: translate('Users'),
              content: (
                <>
                  {rules.teamNote && !readOnly ? (
                    <p className="text-quaternary py-2.5 mb-0">
                      {rules.teamNote}
                    </p>
                  ) : null}
                  <TeamMembersList
                    table={usersTable}
                    Table={MembersTable}
                    scope={proposal}
                    scopeType="proposal"
                    cardBordered={false}
                    hasActionBar={false}
                    fullWidth
                    isRowExpandable={neverExpandable}
                    readOnly={readOnly || rules.readOnly}
                    canRemoveRow={rules.canRemoveRow}
                    getRemoveDisabledReason={rules.getRemoveDisabledReason}
                    showGrantReason={showGrantReason}
                    refetch={refetchUsers}
                  />
                </>
              ),
            },
            {
              key: 'invitations',
              title: translate('Invitations'),
              hidden: !showManagementTabs,
              content: (
                <TeamInvitationsList
                  table={invitationsTable}
                  roles={roles}
                  renderRole={renderInvitationRole}
                  // A call manager oversees the proposal's team without
                  // holding a role on the proposal.
                  canManageRow={() => rules.canManageTeam}
                  canDelete={canDeleteInvitations}
                  mailFooter={mailFooter}
                  cardBordered={false}
                  hasActionBar={false}
                  fullWidth
                />
              ),
            },
            {
              key: 'permissions',
              title: translate('Team changes'),
              hint: translate('Who added or removed whom, and when.'),
              hidden: !showManagementTabs || !changes,
              content: changes,
            },
          ]}
        />
        {comments}
      </CardContent>
    </Card>
  );
};
