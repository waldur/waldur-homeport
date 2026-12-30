import { ComponentType, FC, ReactNode, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { UserRoleDetails } from 'waldur-js-client';
import { TeamTableProps } from 'waldur-projects';
import { ActionsMenu } from 'waldur-table';

import { getGrantReasonColumn } from './grantReasonColumn';
import { RemoveMemberItem } from './RemoveMemberItem';
import { TeamScopeType } from './teamApi';

type TeamMember = UserRoleDetails;

export interface TeamMembersListProps {
  table;
  /** `TeamTable` with the frontend's roles. */
  Table: ComponentType<Omit<TeamTableProps<TeamMember>, 'roles'>>;
  scope: { uuid?: string };
  hideRole?: boolean;
  hideExpiration?: boolean;
  readOnly?: boolean;
  tableFooter?;
  cardBordered?: boolean;
  hasActionBar?: boolean;
  fullWidth?: boolean;
  expandableRow?: FC<{ row: TeamMember }> | (({ row }) => ReactNode);
  /** Which rows `expandableRow` applies to; the others get no caret. */
  isRowExpandable?: (row: TeamMember) => boolean;
  /** Extra items rendered in each row's actions dropdown before Remove. */
  extraRowActions?: FC<{ row: TeamMember }>;
  /** Whether `extraRowActions` renders anything for this row. Without it a row
   * whose only action does not apply would open an empty menu. */
  hasExtraRowActions?: (row: TeamMember) => boolean;
  /** Inline hint next to the role badge, e.g. a "Chair" marker. */
  roleSuffix?: (row: TeamMember) => ReactNode;
  /** Whether the viewer may remove this row's member. */
  canRemoveRow: (row: TeamMember) => boolean;
  /** Why Remove is disabled on this row, shown as its tooltip. */
  getRemoveDisabledReason?: (row: TeamMember) => string | undefined;
  /** Said in Remove's confirmation, e.g. that the change is made for the
   * applicant. */
  removeConfirmationNote?: ReactNode;
  scopeType: TeamScopeType;
  /** A column with why each role was granted. */
  showGrantReason?: boolean;
  /** Called after a member was removed; defaults to reloading the table. */
  refetch?(): void;
}

/** The members of a call's, a round's or a proposal's team. */
export const TeamMembersList: FC<TeamMembersListProps> = ({
  table,
  Table,
  scope,
  hideRole,
  hideExpiration,
  readOnly,
  tableFooter,
  cardBordered,
  hasActionBar,
  fullWidth,
  expandableRow,
  isRowExpandable,
  extraRowActions: ExtraRowActions,
  hasExtraRowActions,
  roleSuffix,
  canRemoveRow,
  getRemoveDisabledReason,
  removeConfirmationNote,
  scopeType,
  showGrantReason,
  refetch,
}) => {
  const rowHasExtra = (row: TeamMember) =>
    Boolean(ExtraRowActions) && (hasExtraRowActions?.(row) ?? true);
  // Stable: the team table rebuilds its columns when this changes.
  const extraColumns = useMemo(
    () => (showGrantReason ? [getGrantReasonColumn<TeamMember>()] : undefined),
    [showGrantReason],
  );
  return (
    <Table
      {...table}
      hideRole={hideRole}
      hideExpiration={hideExpiration}
      extraColumns={extraColumns}
      userFieldPrefix="user_"
      title={translate('Users')}
      verboseName={translate('users')}
      cardBordered={cardBordered}
      hasActionBar={hasActionBar}
      fullWidth={fullWidth}
      minHeight="auto"
      roleSuffix={roleSuffix}
      rowActions={
        readOnly
          ? null
          : ({ row }) =>
              canRemoveRow(row) || rowHasExtra(row) ? (
                <ActionsMenu>
                  {rowHasExtra(row) ? <ExtraRowActions row={row} /> : null}
                  {canRemoveRow(row) ? (
                    <RemoveMemberItem
                      permission={row}
                      refetch={refetch ?? table.fetch}
                      scope={scope}
                      scopeType={scopeType}
                      disabledReason={getRemoveDisabledReason?.(row)}
                      confirmationNote={removeConfirmationNote}
                    />
                  ) : null}
                </ActionsMenu>
              ) : (
                <ActionsMenu disabled tooltip>
                  {null}
                </ActionsMenu>
              )
      }
      footer={tableFooter}
      expandableRow={expandableRow}
      isRowExpandable={isRowExpandable}
    />
  );
};
