import {
  ClockIcon,
  EnvelopeSimpleIcon,
  UserPlusIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useCallback, useMemo } from 'react';
import {
  InfosystemEnvironment,
  infosystemEnvironmentsDeleteUser,
  infosystemEnvironmentsListUsersList,
  InfosystemEnvironmentsListUsersListData,
  Invitation,
  userInvitationsCancel,
  userInvitationsList,
} from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { TeamTableComponent } from '@/customer/team/TeamTableComponent';
import { FilteredEventsButton } from '@/events/FilteredEventsButton';
import { formatJsxTemplate, translate } from '@/i18n';
import { getInvitationDialogSize } from '@/invitations/actions/create/getInvitationDialogSize';
import { getInvitationColumns } from '@/invitations/columns';
import { InvitationExpandableRow } from '@/invitations/InvitationExpandableRow';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PermissionEnum } from '@/permissions/enums';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown, ActionsMenu } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import {
  selectUserInvitationsFilter,
  UserInvitationsFilter,
  UserInvitationsFilterFormId,
} from '@/table/generated/UserInvitationsFilter';
import Table from '@/table/Table';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';

import { canWriteInfosystems } from '../permissions';

import { useInfosystemRoles } from './roles';

const AssignInfosystemUserDialog = lazyComponent(() =>
  import('./InfosystemTeamDialogs').then((module) => ({
    default: module.AssignInfosystemUserDialog,
  })),
);

const UpdateInfosystemUserExpirationDialog = lazyComponent(() =>
  import('./InfosystemTeamDialogs').then((module) => ({
    default: module.UpdateInfosystemUserExpirationDialog,
  })),
);

const InvitationCreateDialog = lazyComponent(() =>
  import('@/invitations/actions/create/InvitationCreateDialog').then(
    (module) => ({ default: module.InvitationCreateDialog }),
  ),
);

/**
 * May the user change the team in this way? The permissions are held on
 * the infosystem (a manager runs its own team) or on its organization (an
 * owner runs every team), as the backend checks them.
 */
const useTeamPermission = (
  infosystem: InfosystemEnvironment,
  permission: string,
) =>
  canWriteInfosystems(
    useUser(),
    infosystem.customer,
    permission,
    infosystem.uuid,
  );

/** The toolbar's Add menu: invite by email, or give an existing user a role. */
const TeamAddDropdown: FC<{
  infosystem: InfosystemEnvironment;
  refetch(): void;
}> = ({ infosystem, refetch }) => {
  const { openDialog } = useModal();
  const user = useUser();
  const { data: roles = [], isLoading: rolesLoading } = useInfosystemRoles(
    infosystem.customer,
  );
  const canAdd = useTeamPermission(
    infosystem,
    PermissionEnum.CREATE_INFOSYSTEM_PERMISSION,
  );
  const invite = useCallback(
    () =>
      openDialog(InvitationCreateDialog, {
        resolve: {
          user,
          scope: { url: infosystem.url, uuid: infosystem.uuid },
          scopeLabel: infosystem.name,
          rolesOverride: roles,
          // An infosystem invitation grants an infosystem role only.
          roleTypes: [],
          enableBulkUpload: true,
          refetch,
        },
        size: getInvitationDialogSize(),
      }),
    [openDialog, user, infosystem, roles, refetch],
  );
  if (!canAdd) return null;
  return (
    <ActionsMenu side="bottom" toggle="add" size="lg" align="start">
      <ActionItem
        title={translate('Invite')}
        iconNode={<EnvelopeSimpleIcon weight="bold" />}
        action={invite}
        disabled={rolesLoading}
        tooltip={rolesLoading ? translate('Loading the roles…') : undefined}
      />
      <ActionItem
        title={translate('Member')}
        iconNode={<UserPlusIcon weight="bold" />}
        action={() =>
          openDialog(AssignInfosystemUserDialog, {
            resolve: { infosystem, refetch },
          })
        }
      />
    </ActionsMenu>
  );
};

/** The role.* events of the infosystem, from the toolbar's Actions menu. */
const TeamPermissionLogButton: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => (
  <FilteredEventsButton
    filter={{
      scope: infosystem.url,
      event_type: ['role_granted', 'role_revoked', 'role_updated'],
    }}
    asDropdownItem
  />
);

const RevokeAction: FC<{
  row;
  infosystem: InfosystemEnvironment;
  refetch(): void;
  disabledReason?: string;
}> = ({ row, infosystem, refetch, disabledReason }) => {
  const revoke = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemEnvironmentsDeleteUser({
        path: { uuid: infosystem.uuid },
        body: { user: row.user_uuid, role: row.role_name } as any,
      }),
    successMessage: translate('Role has been revoked.'),
    errorMessage: translate('Unable to revoke role.'),
    refetch,
    confirmation: {
      title: translate('Confirmation'),
      body: translate(
        'Are you sure you want to revoke the role of {name} in this infosystem?',
        { name: <b>{row.user_full_name || row.user_username}</b> },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Revoke')}
      action={() => revoke.mutate()}
      disabled={revoke.isPending || Boolean(disabledReason)}
      tooltip={disabledReason}
    />
  );
};

const MemberRowActions: FC<{
  row;
  infosystem: InfosystemEnvironment;
  refetch(): void;
}> = ({ row, infosystem, refetch }) => {
  const { openDialog } = useModal();
  const user = useUser();
  const canUpdate = useTeamPermission(
    infosystem,
    PermissionEnum.UPDATE_INFOSYSTEM_PERMISSION,
  );
  const canDelete = useTeamPermission(
    infosystem,
    PermissionEnum.DELETE_INFOSYSTEM_PERMISSION,
  );
  // The API lets nobody change their own role in the infosystem with
  // the permission that role gives: only one from the organization will do.
  const ownRow = Boolean(user?.uuid) && user.uuid === row.user_uuid;
  const ownReason =
    ownRow &&
    !user.is_staff &&
    !canWriteInfosystems(
      user,
      infosystem.customer,
      PermissionEnum.UPDATE_INFOSYSTEM_PERMISSION,
    )
      ? translate(
          'You cannot change your own role. Ask another manager, or an owner of the organization.',
        )
      : undefined;
  if (!canUpdate && !canDelete) return null;
  return (
    <ActionsDropdown row={row} refetch={refetch}>
      {canUpdate && (
        <ActionItem
          title={translate('Update expiration')}
          disabled={Boolean(ownReason)}
          tooltip={ownReason}
          iconNode={<ClockIcon weight="bold" />}
          action={() =>
            openDialog(UpdateInfosystemUserExpirationDialog, {
              resolve: { row, infosystemUuid: infosystem.uuid, refetch },
              size: 'sm',
            })
          }
        />
      )}
      {canDelete && (
        <RevokeAction
          row={row}
          infosystem={infosystem}
          refetch={refetch}
          disabledReason={ownReason}
        />
      )}
    </ActionsDropdown>
  );
};

interface ListProps {
  infosystem: InfosystemEnvironment;
  tableTabs: any[];
}

/** The members of the infosystem's team, from its role endpoint. */
const MembersList: FC<ListProps> = ({ infosystem, tableTabs }) => {
  const tableProps = useTable({
    table: `InfosystemTeam-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemEnvironmentsListUsersList, {
      path: {
        uuid: infosystem.uuid,
      } satisfies InfosystemEnvironmentsListUsersListData['path'],
    }),
    queryField: 'search_string',
    // The row actions need the user and role, which no visible column asks
    // for.
    mandatoryFields: [
      'uuid',
      'user_uuid',
      'user_username',
      'user_full_name',
      'user_email',
      'user_image',
      'role_name',
      'role_uuid',
      'expiration_time',
    ],
  });
  const rowActions = useMemo(
    () =>
      ({ row }) => (
        <MemberRowActions
          row={row}
          infosystem={infosystem}
          refetch={tableProps.fetch}
        />
      ),
    [infosystem, tableProps.fetch],
  );
  return (
    <TeamTableComponent
      {...tableProps}
      userFieldPrefix="user_"
      title={translate('Team')}
      tabs={tableTabs}
      tableActions={
        <TeamAddDropdown infosystem={infosystem} refetch={tableProps.fetch} />
      }
      dropdownActions={<TeamPermissionLogButton infosystem={infosystem} />}
      rowActions={rowActions}
      enableExport
      showExportInDropdown
    />
  );
};

const CancelInvitationAction: FC<{ row: Invitation; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const cancel = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => userInvitationsCancel({ path: { uuid: row.uuid } }),
    successMessage: translate('Invitation canceled.'),
    errorMessage: translate('Unable to cancel invitation.'),
    refetch,
    confirmation: {
      title: translate('Confirmation'),
      body: translate(
        'Cancel invitation for {email}?',
        { email: <b>{row.email}</b> },
        formatJsxTemplate,
      ),
    },
  });
  return (
    <ActionItem
      title={translate('Cancel')}
      action={() => cancel.mutate()}
      iconNode={<XCircleIcon weight="bold" />}
      className="text-danger"
      disabled={row.state !== 'pending' || cancel.isPending}
      tooltip={
        row.state !== 'pending'
          ? translate('Only pending invitations can be canceled.')
          : undefined
      }
    />
  );
};

/** Email invitations into the infosystem's team. */
const InvitationsList: FC<ListProps> = ({ infosystem, tableTabs }) => {
  const formId = `infosystem-invitations-${infosystem.uuid}`;
  const values = useFilterValues(formId);
  const stateFilter = useMemo(
    () => selectUserInvitationsFilter(values),
    [values],
  );
  const filter = useMemo(
    // The API filters by the scope's url.
    () => ({ ...stateFilter, scope: infosystem.url }),
    [stateFilter, infosystem.url],
  );
  const tableProps = useTable({
    table: formId,
    syncFiltersToURL: true,
    fetchData: createFetcher(userInvitationsList),
    filter,
    queryField: 'email',
  });
  return (
    <Table<Invitation>
      {...tableProps}
      title={translate('Team')}
      tabs={tableTabs}
      verboseName={translate('infosystem invitations')}
      hasQuery
      filters={<UserInvitationsFilter />}
      columns={getInvitationColumns()}
      expandableRow={InvitationExpandableRow}
      rowActions={({ row }) => (
        <ActionsDropdown row={row} refetch={tableProps.fetch}>
          <CancelInvitationAction row={row} refetch={tableProps.fetch} />
        </ActionsDropdown>
      )}
      tableActions={
        <TeamAddDropdown infosystem={infosystem} refetch={tableProps.fetch} />
      }
      dropdownActions={<TeamPermissionLogButton infosystem={infosystem} />}
      enableExport
      showExportInDropdown
      formId={UserInvitationsFilterFormId}
    />
  );
};

/**
 * The Team tab of the infosystem's Edit view: its members and its
 * invitations, a sub-tab each (`?team_tab=`), as an offering's Team tab.
 */
export const InfosystemTeam: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const { params } = useCurrentStateAndParams();
  const tableTabs = useMemo(
    () => [
      {
        key: 'active',
        title: translate('Active'),
        params: { team_tab: 'active' },
        default: true,
      },
      {
        key: 'invitations',
        title: translate('Invitations'),
        params: { team_tab: 'invitations' },
      },
    ],
    [],
  );
  return params.team_tab === 'invitations' ? (
    <InvitationsList infosystem={infosystem} tableTabs={tableTabs} />
  ) : (
    <MembersList infosystem={infosystem} tableTabs={tableTabs} />
  );
};
