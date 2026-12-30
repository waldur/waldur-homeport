import { FC, ReactNode, useCallback } from 'react';
import { formatDate, translate } from 'waldur-i18n-runtime';
import { Invitation } from 'waldur-js-client';
import {
  formatInvitationState,
  InvitationDetails,
  InvitationMenu,
  RoleBadge,
  TeamRole,
} from 'waldur-projects';
import { DASH_ESCAPE_CODE, Table } from 'waldur-table';
import { Avatar, CopyToClipboardButton } from 'waldur-ui';

export interface TeamInvitationsListProps {
  table;
  /** The deployment's roles, for their names and colours. */
  roles: TeamRole[];
  /** A row's role, in place of its badge alone. */
  renderRole?: (row: Invitation) => ReactNode;
  hideRole?: boolean;
  cardBordered?: boolean;
  hasActionBar?: boolean;
  fullWidth?: boolean;
  /** Whether the viewer may resend and cancel this invitation. */
  canManageRow: (row: Invitation) => boolean;
  /** Offers Delete too: staff only. */
  canDelete?: boolean;
  /** Said when Resend and Cancel are confirmed, e.g. that the change is made
   * for the applicant; without it they are not confirmed. */
  confirmationNote?: ReactNode;
  /** What the deployment adds below the message of every mail. */
  mailFooter?: string;
}

/** Who was invited to a call's or a proposal's team. */
export const TeamInvitationsList: FC<TeamInvitationsListProps> = ({
  table,
  roles,
  renderRole,
  hideRole,
  cardBordered,
  hasActionBar,
  fullWidth,
  canManageRow,
  canDelete,
  confirmationNote,
  mailFooter,
}) => {
  // Stable: the table renders it as a component.
  const ExpandableRow = useCallback(
    ({ row }: { row: Invitation }) => (
      <InvitationDetails invitation={row} mailFooter={mailFooter} />
    ),
    [mailFooter],
  );
  return (
    <Table<Invitation>
      {...table}
      columns={[
        {
          title: translate('Email'),
          render: ({ row }) => (
            <div className="flex items-center gap-1">
              <Avatar name={row.email} />
              {row.email}
              <CopyToClipboardButton value={row.email} />
            </div>
          ),
          orderField: 'email',
        },
        hideRole
          ? undefined
          : {
              title: translate('Role'),
              render: ({ row }) =>
                renderRole ? (
                  renderRole(row)
                ) : row.role_name ? (
                  <RoleBadge
                    roleName={row.role_name}
                    role={roles.find((role) => role.name === row.role_name)}
                  />
                ) : (
                  DASH_ESCAPE_CODE
                ),
            },
        {
          title: translate('Status'),
          orderField: 'state',
          render: ({ row }) => formatInvitationState(row.state),
        },
        {
          title: translate('Created at'),
          orderField: 'created',
          render: ({ row }) => formatDate(row.created),
        },
        {
          title: translate('Expires at'),
          orderField: 'expires',
          render: ({ row }) => formatDate(row.expires),
        },
      ]}
      rowActions={({ row, fetch }) => (
        <InvitationMenu
          invitation={row}
          refetch={fetch}
          canManage={canManageRow(row)}
          canDelete={canDelete}
          confirmationNote={confirmationNote}
        />
      )}
      title={translate('Invitations')}
      verboseName={translate('invitations')}
      cardBordered={cardBordered}
      hasActionBar={hasActionBar}
      hasQuery={true}
      fullWidth={fullWidth}
      minHeight="auto"
      // Without the action bar there is no search to repeat.
      placeholderHasRetry={hasActionBar !== false}
      expandableRow={ExpandableRow}
    />
  );
};
