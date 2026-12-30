import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

/**
 * Mirrors UserRoleDeleteSerializer: the delete permission of the scope type,
 * held on the scope's organization or on the scope itself. The Team tab is
 * shared by calls and proposals, so either permission counts. With `skip`
 * the caller decides instead and nothing is checked.
 */
export const useCanRemoveTeamMember = (
  scope: { uuid?: string; customer_uuid?: string },
  skip = false,
): boolean => {
  const user = useUser();
  if (skip) {
    return false;
  }
  return [
    PermissionEnum.DELETE_CALL_PERMISSION,
    PermissionEnum.DELETE_PROPOSAL_PERMISSION,
  ].some((permission) =>
    hasPermission(user, {
      permission,
      scopeId: scope?.uuid,
      customerId: scope?.customer_uuid,
    }),
  );
};
