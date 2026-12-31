import { InvitationCreateButton } from '@/invitations/actions/create/InvitationCreateButton';
import { useCreateInvitation } from '@/invitations/actions/useCreateInvitation';
import { GenericInvitationContext } from '@/invitations/types';
import { ActionsMenu } from '@/table/ActionsDropdown';

import { AddUserButton, useCanAddTeamMember } from './AddUserButton';

interface TeamDropdownActionsProps extends GenericInvitationContext {
  refetchUsers?(): void;
  refetchInvitations?(): void;
  /** Overrides who may add a member, see AddUserButton. */
  canAddUser?: boolean;
  /** Overrides who may invite by mail; false leaves the item out. */
  canInvite?: boolean;
}

export const TeamDropdownActions = ({
  refetchUsers,
  refetchInvitations,
  canAddUser,
  canInvite,
  ...rest
}: TeamDropdownActionsProps) => {
  // The member picker only finds users the current user can already see, so
  // it points whoever may invite to the invitation dialog instead.
  const invitation = useCreateInvitation({
    refetch: refetchInvitations,
    ...rest,
  });
  const mayInvite = canInvite ?? invitation.canInvite;
  const { canAddUser: mayAdd, reason } = useCanAddTeamMember(
    rest.scope,
    canAddUser,
    rest.roleTypes,
  );
  // Nothing in the menu is open to the user: Add itself is disabled and says
  // who may, as on the organisation's call management team, rather than
  // opening on items that are all disabled.
  const nothingToAdd = !mayAdd && !mayInvite;
  return (
    <ActionsMenu
      side="bottom"
      toggle="add"
      align="start"
      disabled={nothingToAdd}
      tooltip={nothingToAdd ? reason : undefined}
    >
      {canInvite === false ? null : (
        <InvitationCreateButton
          refetch={refetchInvitations}
          canInvite={canInvite}
          {...rest}
        />
      )}
      <AddUserButton
        refetch={refetchUsers}
        canAddUser={canAddUser}
        onInviteByMail={mayInvite ? invitation.callback : undefined}
        {...rest}
      />
    </ActionsMenu>
  );
};
