import { useQueryClient } from '@tanstack/react-query';
import { FC, ReactNode, useCallback, useMemo, useRef } from 'react';
import { userInvitationsList, UserRoleDetails } from 'waldur-js-client';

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
import { emptyTableFetcher } from '@/provider-helpdesk/common/emptyTableFetcher';
import { createFetcher } from '@/table/api';
import { EmbeddedTabs } from '@/table/EmbeddedTabs';
import { TableNav } from '@/table/TableNav';
import { useTable } from '@/table/useTable';

import { CALL_REVIEWERS_QUERY_KEY } from '../constants';

import { InvitationsList } from './InvitationsList';
import { ReviewerExpandableRow } from './ReviewerExpandableRow';
import { getTeamScopeType, listTeamUsersApi } from './teamApi';
import { TeamDropdownActions } from './TeamDropdownActions';
import { TEAM_EVENT_TYPES } from './teamRules';
import { UsersList } from './UsersList';
import { CALL_EXPERTS_QUERY_KEY } from './WaitingForContract';

const isReviewerRow = (row: UserRoleDetails) =>
  row.role_name === RoleEnum.CALL_REVIEWER ||
  row.role_name === RoleEnum.ROUND_REVIEWER;

/** The team of a call or of one of its rounds; a proposal's is
 * `ProposalTeamSection`. */
export const TeamSection: FC<
  GenericInvitationContext & {
    title: string;
    readOnlyMode?: boolean;
    hasTeamTabs?: boolean;
    extraRowActions?: FC<{ row: UserRoleDetails }>;
    hasExtraRowActions?: (row: UserRoleDetails) => boolean;
    roleSuffix?: (row: UserRoleDetails) => ReactNode;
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

  const scopeType = getTeamScopeType(props.roleTypes);

  const usersFilter = useMemo(
    () => ({
      role: props.roles,
    }),
    [props.roles],
  );

  // useTableQuery runs onFetch in an effect keyed on the callback, so an
  // inline function would run it on every render. The latest handler is kept
  // in a ref behind a stable callback.
  const onUsersFetchRef = useRef<(rows: any[]) => void>(undefined);
  onUsersFetchRef.current = (rows) => {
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
  // (paging, search).
  const fetchUsers = usersTable.fetch;
  const refetchUsers = useCallback(() => {
    fetchUsers();
    // Who waits for an expert contract changes with the team.
    queryClient.invalidateQueries({ queryKey: [CALL_EXPERTS_QUERY_KEY] });
  }, [fetchUsers, queryClient]);

  // Invitations and the change log are for those who manage the team. A round
  // has no invitations of its own; its changes are on the call's.
  const showManagementTabs = !props.readOnlyMode && scopeType !== 'round';

  return (
    <Card bordered>
      <CardHeader className="pt-3 pb-1.5">
        <CardTitle as="div">
          <h3>{props.title}</h3>
        </CardTitle>
        <CardToolbar className="gap-3">
          {props.headerActions}
          {props.readOnlyMode ? null : (
            <TeamDropdownActions
              refetchUsers={refetchUsers}
              refetchInvitations={invitationsTable.fetch}
              {...props}
              {...(props.canManageMembers !== undefined && {
                canAddUser: props.canManageMembers,
                // An invitation names a call, not one of its rounds.
                canInvite: scopeType === 'round' ? false : undefined,
              })}
            />
          )}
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
                  readOnly={props.readOnlyMode}
                  extraRowActions={props.extraRowActions}
                  hasExtraRowActions={props.hasExtraRowActions}
                  roleSuffix={props.roleSuffix}
                  canRemoveRow={
                    props.canManageMembers !== undefined
                      ? () => props.canManageMembers
                      : undefined
                  }
                  scopeType={scopeType}
                  refetch={refetchUsers}
                />
              ),
            },
            {
              key: 'invitations',
              title: translate('Invitations'),
              hidden: !showManagementTabs,
              content: (
                <InvitationsList
                  table={invitationsTable}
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
      </CardContent>
    </Card>
  );
};
