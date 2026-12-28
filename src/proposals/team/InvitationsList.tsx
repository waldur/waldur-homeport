import { FunctionComponent, ReactNode } from 'react';

import { Avatar } from 'waldur-ui';

import { CopyToClipboardButton } from '@/core/CopyToClipboardButton';
import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { formatInvitationState } from '@/invitations/choices';
import { InvitationActions } from '@/invitations/InvitationActions';
import { InvitationExpandableRow } from '@/invitations/InvitationExpandableRow';
import Table from '@/table/Table';
import { RoleField } from '@/user/affiliations/RoleField';

export const InvitationsList: FunctionComponent<{
  table;
  hideRole;
  cardBordered?;
  hasActionBar?;
  fullWidth?;
  /** See InvitationActions. */
  canManage?: boolean;
  /** See InvitationActions. */
  confirmationNote?: ReactNode;
}> = ({
  table,
  hideRole,
  cardBordered,
  hasActionBar,
  fullWidth,
  canManage,
  confirmationNote,
}) => {
  return (
    <Table
      {...table}
      columns={[
        {
          title: translate('Email'),
          render: ({ row }) => (
            <div className="flex items-center gap-1">
              <Avatar name={row?.email} />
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
              render: RoleField,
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
        <InvitationActions
          invitation={row}
          refetch={fetch}
          canManage={canManage}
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
      expandableRow={InvitationExpandableRow}
    />
  );
};
