import { FC } from 'react';

import { ActionsMenu } from '@/table/ActionsDropdown';
import { useUser } from '@/workspace/hooks';

import { AddUserButton } from './AddUserButton';
import {
  canAssignExistingUsers,
  canManageResourceTeam,
} from './canManageResourceTeam';
import { InviteUserButton } from './InviteUserButton';

interface ResourceTeamAddDropdownProps {
  scope: 'resource' | 'resource_project';
  scopeUuid: string;
  scopeUrl: string;
  scopeLabel: string;
  /** Parent project's uuid — used by AddUserDialog for permission checks */
  projectUuid: string;
  /** Parent customer's uuid — used by hasPermission */
  customerUuid: string;
  offering;
  /** Whether to show the Assign-existing item (gated by Invite as well) */
  showAssign?: boolean;
  /**
   * Button size. Use `'lg'` (default) in main/top-level table toolbars,
   * `'sm'` inside nested/expandable rows so the button fits the slim
   * nested header pattern.
   */
  size?: 'sm' | 'lg';
  refetch(): void;
}

/**
 * Team toolbar "Add" dropdown. Mirrors the org-level
 * `TeamDropdownActions` shape — primary "+ Add" button with caret,
 * dropdown menu containing Invite and (when permitted) Assign — but
 * parameterized by scope so it works for both Resource and
 * ResourceProject. Invite is gated by the team permission (see
 * `canManageResourceTeam`), held by project managers and above, or by a
 * manager on the resource or resource project itself. Assign also needs
 * that permission on the project or organization (`canAssignExistingUsers`):
 * without it there is no one the picker could offer.
 *
 * Hidden entirely if the user has no permission to invite (the only
 * always-applicable action of the two).
 */
export const ResourceTeamAddDropdown: FC<ResourceTeamAddDropdownProps> = ({
  scope,
  scopeUuid,
  scopeUrl,
  scopeLabel,
  projectUuid,
  customerUuid,
  offering,
  showAssign = true,
  size = 'lg',
  refetch,
}) => {
  const user = useUser();
  const canInvite = canManageResourceTeam(user, {
    scope,
    scopeUuid,
    projectUuid,
    customerUuid,
  });
  if (!canInvite) return null;
  const canAssign =
    showAssign &&
    canAssignExistingUsers(user, { scope, projectUuid, customerUuid });

  return (
    <ActionsMenu side="bottom" toggle="add" size={size} align="start">
      <InviteUserButton
        scopeUrl={scopeUrl}
        scopeUuid={scopeUuid}
        scopeLabel={scopeLabel}
        contentType={scope}
        offeringUuid={offering?.uuid}
        user={user}
        refetch={refetch}
      />
      {canAssign && (
        <AddUserButton
          scope={scope}
          scopeUuid={scopeUuid}
          projectUuid={projectUuid}
          customerUuid={customerUuid}
          offering={offering}
          refetch={refetch}
        />
      )}
    </ActionsMenu>
  );
};
