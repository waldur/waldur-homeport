import { User } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { hasConsumerPermission } from '@/permissions/hasPermission';
import { RootState } from '@/store/reducers';
import { getCustomer, getUser } from '@/workspace/selectors';

type PermissionUser = Pick<User, 'is_staff' | 'permissions'>;

/**
 * May the user change infosystems of the organization? The API checks the
 * permission on the organization alone: a role on the organization itself, or
 * a site-wide one, carrying it. A role in one of its projects lets the user
 * see the organization's infosystems, never change them.
 */
export const canWriteInfosystems = (
  user: PermissionUser | undefined,
  customerUuid: string | undefined | null,
  permission: string = PermissionEnum.UPDATE_INFOSYSTEM,
): boolean =>
  Boolean(user && customerUuid) &&
  hasConsumerPermission(user, { permission, customerId: customerUuid });

/**
 * May the user create an infosystem in some organization? The dialog asks for
 * the organization, where the permission is checked again.
 */
export const canCreateInfosystemsSomewhere = (
  user: PermissionUser | undefined,
): boolean => {
  if (!user) return false;
  if (user.is_staff) return true;
  return (
    user.permissions?.some(
      ({ scope_type, role_name }) =>
        (scope_type === 'customer' || scope_type === 'global') &&
        !!ENV.roles
          .find(({ name }) => name === role_name)
          ?.permissions.includes(PermissionEnum.CREATE_INFOSYSTEM),
    ) ?? false
  );
};

/**
 * Route guard of the workspace's Manage tab. The workspace's resolve makes
 * the infosystem's organization the current one.
 */
export const canUpdateCurrentInfosystems = (state: RootState) =>
  canWriteInfosystems(getUser(state), getCustomer(state)?.uuid);

/** Route guard of the organization's "Create infosystem" page. */
export const canCreateCurrentInfosystems = (state: RootState) =>
  canWriteInfosystems(
    getUser(state),
    getCustomer(state)?.uuid,
    PermissionEnum.CREATE_INFOSYSTEM,
  );
