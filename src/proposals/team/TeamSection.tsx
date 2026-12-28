import { useQueryClient } from '@tanstack/react-query';
import { FC, ReactNode, useCallback, useMemo, useRef } from 'react';
import { userInvitationsList } from 'waldur-js-client';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
} from 'waldur-ui';

import { BaseEventsList } from '@/events/BaseEventsList';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { GenericInvitationContext } from '@/invitations/types';
import { RoleEnum } from '@/permissions/enums';
import { GenericPermission } from '@/permissions/types';
import { emptyTableFetcher } from '@/provider-helpdesk/common/emptyTableFetcher';
import { createFetcher } from '@/table/api';
import { EmbeddedTabs } from '@/table/EmbeddedTabs';
import { TableNav } from '@/table/TableNav';
import { useTable } from '@/table/useTable';

import { CALL_REVIEWERS_QUERY_KEY } from '../constants';
import { AddCommentButton } from '../proposal/create-review/AddCommentButton';
import { FieldReviewComments } from '../proposal/create-review/FieldReviewComments';
import { Proposal, ProposalReview } from '../types';

import { InvitationsList } from './InvitationsList';
import { ReviewerExpandableRow } from './ReviewerExpandableRow';
import { getTeamScopeType, listTeamUsersApi } from './teamApi';
import { TeamDropdownActions } from './TeamDropdownActions';
import { TEAM_EVENT_TYPES } from './teamRules';
import { useProposalTeamRules } from './useProposalTeamRules';
import { UsersList } from './UsersList';
import { CALL_EXPERTS_QUERY_KEY } from './WaitingForContract';

const isReviewerRow = (row: GenericPermission) =>
  row.role_name === RoleEnum.CALL_REVIEWER ||
  row.role_name === RoleEnum.ROUND_REVIEWER;

export const TeamSection: FC<
  GenericInvitationContext & {
    title: string;
    change?(field: string, value: any): void;
    reviews?: ProposalReview[];
    onAddCommentClick?({ commentField, label }): void;
    readOnlyMode?: boolean;
    id?: string;
    hasTeamTabs?: boolean;
    extraRowActions?: FC<{ row: GenericPermission }>;
    hasExtraRowActions?: (row: GenericPermission) => boolean;
    roleSuffix?: (row: GenericPermission) => ReactNode;
    /** Whether a reviewer's row opens onto their reviewer profile: only
     * for those the backend shows the call's reviewers to, as for anyone
     * else it would always be empty. */
    showReviewerProfiles?: boolean;
    /** Who may add and remove members, when the scope's team is run from
     * another scope: a round's from its call. */
    canManageMembers?: boolean;
    /** Controls shown in the card header before the add menu. */
    headerActions?: ReactNode;
  }
> = (props) => {
  const queryClient = useQueryClient();
  const hideRole = props.roles && props.roles.length === 1;

  const roleType = props.roleTypes?.[0];
  // A proposal's team follows rules of its own: who may grant or revoke which
  // role depends on the proposal's state and the viewer's role on it or on
  // its call, not only on the scope's team permission.
  const isProposalTeam = roleType === 'proposal' && !props.roles;
  const proposal = isProposalTeam ? (props.scope as Proposal) : undefined;
  const rules = useProposalTeamRules(proposal);
  const scopeType = getTeamScopeType(props.roleTypes);

  const usersFilter = useMemo(
    () => ({
      role: props.roles,
    }),
    [props.roles],
  );

  // useTableQuery runs onFetch in an effect keyed on the callback, so an
  // inline function would run it on every render (every keystroke in the
  // draft form). The latest handler is kept in a ref behind a stable callback.
  const onUsersFetchRef = useRef<(rows: any[]) => void>(undefined);
  onUsersFetchRef.current = (rows) => {
    if (props.change) {
      props.change('users', rows);
    }
    // Update query data for the call reviewers
    if (props.roles && props.roles.includes(RoleEnum.CALL_REVIEWER)) {
      const newReviewers = rows.filter(
        (row) => row.role_name === RoleEnum.CALL_REVIEWER,
      );
      queryClient.setQueryData(
        [CALL_REVIEWERS_QUERY_KEY, props.scope.uuid],
        newReviewers,
      );
    }
  };
  const onUsersFetch = useCallback(
    (rows: any[]) => onUsersFetchRef.current?.(rows),
    [],
  );

  const usersTable = useTable({
    table: `UserList${props.title}`,
    fetchData: createFetcher(listTeamUsersApi(scopeType), {
      path: { uuid: props.scope.uuid },
    }),
    filter: usersFilter,
    onFetch: onUsersFetch,
  });

  const invitationsFilter = useMemo(
    () => ({ scope: props.scope.url }),
    [props.scope],
  );
  const invitationsTable = useTable({
    table: `UserInvitations${props.title}`,
    // A round has no invitations of its own, and the API refuses it as a scope.
    fetchData:
      scopeType === 'round'
        ? emptyTableFetcher
        : createFetcher(userInvitationsList),
    queryField: 'email',
    filter: invitationsFilter,
  });

  const eventsFilter = useMemo(
    () => ({
      scope: props.scope.url,
      event_type: TEAM_EVENT_TYPES,
    }),
    [props.scope],
  );

  // After a member was added or removed, not on every reload of the table
  // (paging, search): the team change may decide whether the proposal can be
  // submitted.
  const fetchUsers = usersTable.fetch;
  const onTeamChange = rules?.onTeamChange;
  const fetchInvitations = invitationsTable.fetch;
  const singleManager = proposal?.call_single_proposal_manager;
  const refetchUsers = useCallback(() => {
    fetchUsers();
    onTeamChange?.();
    // Handing the proposal over cancels its open manager invitations.
    if (singleManager) {
      fetchInvitations();
    }
    // Who waits for an expert contract changes with the team.
    queryClient.invalidateQueries({ queryKey: [CALL_EXPERTS_QUERY_KEY] });
  }, [fetchUsers, onTeamChange, queryClient, singleManager, fetchInvitations]);

  const showTeamActions = !props.readOnlyMode && (!rules || rules.dropdown);
  // Invitations and the change log are for those who manage the team.
  const showManagementTabs =
    !props.readOnlyMode &&
    (!rules || rules.canManageTeam) &&
    // A round has no invitations of its own; its changes are on the call's.
    scopeType !== 'round';

  return (
    <Card bordered id={props.id}>
      <CardHeader className="pt-3 pb-1.5">
        <CardTitle as="div">
          <h3>{props.title}</h3>
        </CardTitle>
        <CardToolbar className="gap-3">
          {props.headerActions}
          {showTeamActions ? (
            <TeamDropdownActions
              refetchUsers={refetchUsers}
              refetchInvitations={invitationsTable.fetch}
              {...props}
              {...rules?.dropdown}
              {...(props.canManageMembers !== undefined && {
                canAddUser: props.canManageMembers,
                // An invitation names a call, not one of its rounds.
                canInvite: scopeType === 'round' ? false : undefined,
              })}
            />
          ) : props.onAddCommentClick ? (
            <AddCommentButton
              review={props.reviews?.[0]}
              onClick={() =>
                props.onAddCommentClick({
                  commentField: 'comment_team',
                  label: props.title,
                })
              }
            />
          ) : null}
        </CardToolbar>
      </CardHeader>
      {props.hasTeamTabs &&
        !isFeatureVisible(MarketplaceFeatures.call_only) && (
          <CardHeader className="border-b border-b-secondary items-stretch py-0 min-h-auto">
            <TableNav
              tabs={[
                {
                  key: 'reviewers',
                  title: translate('Reviewers'),
                  state: 'protected-call.main',
                  params: { tab: 'reviewers' },
                },
                {
                  key: 'managers',
                  title: translate('Managers'),
                  state: 'protected-call.main',
                  params: { tab: 'managers' },
                },
              ]}
            />
          </CardHeader>
        )}
      <CardContent className="pt-0">
        {/* Invitations and the permissions log are management surfaces the
            backend denies to reviewers; in read-only (review) mode we show
            only the team roster so the info matches the viewer's role. */}
        <EmbeddedTabs
          defaultValue="users"
          className="min-h-[175px]"
          tabs={[
            {
              key: 'users',
              title: translate('Users'),
              content: (
                <>
                  {rules?.teamNote && !props.readOnlyMode ? (
                    <p className="text-quaternary py-2.5 mb-0">
                      {rules.teamNote}
                    </p>
                  ) : null}
                  <UsersList
                    table={usersTable}
                    scope={props.scope}
                    hideRole={hideRole}
                    cardBordered={false}
                    hasActionBar={false}
                    fullWidth
                    expandableRow={
                      props.showReviewerProfiles &&
                      (props.roles?.includes(RoleEnum.CALL_REVIEWER) ||
                        props.roles?.includes(RoleEnum.ROUND_REVIEWER))
                        ? ReviewerExpandableRow
                        : undefined
                    }
                    // Only a reviewer has a reviewer profile to show.
                    isRowExpandable={isReviewerRow}
                    readOnly={props.readOnlyMode || rules?.readOnly}
                    extraRowActions={props.extraRowActions}
                    hasExtraRowActions={props.hasExtraRowActions}
                    roleSuffix={props.roleSuffix}
                    canRemoveRow={
                      rules?.canRemoveRow ??
                      (props.canManageMembers !== undefined
                        ? () => props.canManageMembers
                        : undefined)
                    }
                    getRemoveDisabledReason={rules?.getRemoveDisabledReason}
                    scopeType={scopeType}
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
                <InvitationsList
                  table={invitationsTable}
                  // A call manager oversees the proposal's team without
                  // holding a role on the proposal.
                  canManage={rules?.canManageTeam}
                  hideRole={hideRole}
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
              hidden: !showManagementTabs,
              content: (
                <BaseEventsList
                  table={`permissions-log${props.scope.url}`}
                  filter={eventsFilter}
                  cardBordered={false}
                  hasActionBar={false}
                  fullWidth
                  minHeight="auto"
                />
              ),
            },
          ]}
        />

        <FieldReviewComments
          reviews={props.reviews}
          fieldName="comment_team"
          space={0}
        />
      </CardContent>
    </Card>
  );
};
