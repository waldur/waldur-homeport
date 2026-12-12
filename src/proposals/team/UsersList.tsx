import { FC, ReactNode, useMemo } from 'react';

import { TeamTableComponent } from '@/customer/team/TeamTableComponent';
import { translate } from '@/i18n';
import {
  getGrantReasonColumn,
  isGrantReasonEnabled,
} from '@/permissions/grantReason';
import { GenericPermission } from '@/permissions/types';
import { ActionsMenu } from '@/table/ActionsDropdown';

import { TeamScopeType } from './teamApi';
import { UserRemoveButton, useCanRemoveTeamMember } from './UserRemoveButton';

interface UsersListProps {
  table;
  scope;
  hideRole?: boolean;
  hideExpiration?: boolean;
  readOnly?: boolean;
  tableFooter?;
  cardBordered?: boolean;
  hasActionBar?: boolean;
  fullWidth?: boolean;
  expandableRow?: FC<{ row: GenericPermission }> | (({ row }) => ReactNode);
  /** Which rows `expandableRow` applies to; the others get no caret. */
  isRowExpandable?: (row: GenericPermission) => boolean;
  /** Extra items rendered in each row's actions dropdown before Remove. */
  extraRowActions?: FC<{ row: GenericPermission }>;
  /** Whether `extraRowActions` renders anything for this row. Without it a row
   * whose only action does not apply would open an empty menu. */
  hasExtraRowActions?: (row: GenericPermission) => boolean;
  /** Inline hint next to the role badge, e.g. a "Chair" marker. */
  roleSuffix?: (row: GenericPermission) => ReactNode;
  /** Whether this row may be removed, when the scope has rules of its own
   * (e.g. a proposal team). Without it the scope's team permission decides. */
  canRemoveRow?: (row: GenericPermission) => boolean;
  /** Why Remove is disabled on this row, shown as its tooltip. */
  getRemoveDisabledReason?: (row: GenericPermission) => string | undefined;
  /** Said in Remove's confirmation, e.g. that the change is made for the
   * applicant. */
  removeConfirmationNote?: ReactNode;
  scopeType: TeamScopeType;
  /** Called after a member was removed; defaults to reloading the table. */
  refetch?(): void;
}

export const UsersList: FC<UsersListProps> = ({
  table,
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
  refetch,
}) => {
  // One source of truth: the caller's rule when given, else the permission.
  const canRemoveMember = useCanRemoveTeamMember(scope, Boolean(canRemoveRow));
  const canRemove = (row: GenericPermission) =>
    canRemoveRow ? canRemoveRow(row) : canRemoveMember;
  const rowHasExtra = (row: GenericPermission) =>
    Boolean(ExtraRowActions) && (hasExtraRowActions?.(row) ?? true);
  // Stable: the team table rebuilds its columns when this changes.
  const showGrantReason = isGrantReasonEnabled();
  const extraColumns = useMemo(
    () =>
      showGrantReason ? [getGrantReasonColumn<GenericPermission>()] : undefined,
    [showGrantReason],
  );
  return (
    <TeamTableComponent<GenericPermission>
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
              canRemove(row) || rowHasExtra(row) ? (
                <ActionsMenu>
                  {rowHasExtra(row) ? <ExtraRowActions row={row} /> : null}
                  {canRemove(row) ? (
                    <UserRemoveButton
                      permission={row}
                      refetch={refetch ?? table.fetch}
                      scope={scope}
                      scopeType={scopeType}
                      canRemove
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
