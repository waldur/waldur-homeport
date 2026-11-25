import { User } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import {
  hasConsumerPermission,
  hasPermission,
} from '@/permissions/hasPermission';
import { RootState } from '@/store/reducers';
import { getCustomer, getUser } from '@/workspace/selectors';

type PermissionUser = Pick<User, 'is_staff' | 'permissions'>;

/**
 * May the user act on infosystems of the organization, or on one of them?
 * The API checks the permission on the infosystem itself (a role in its
 * team) and on its organization (a role on the organization, or a
 * site-wide one). A role in one of its projects lets the user see the
 * organization's infosystems, never change them.
 */
export const canWriteInfosystems = (
  user: PermissionUser | undefined,
  customerUuid: string | undefined | null,
  permission: string = PermissionEnum.UPDATE_INFOSYSTEM,
  infosystemUuid?: string | null,
): boolean =>
  Boolean(user) &&
  ((Boolean(customerUuid) &&
    hasConsumerPermission(user, { permission, customerId: customerUuid })) ||
    (Boolean(infosystemUuid) &&
      Boolean(
        hasPermission(user, { permission, infosystemId: infosystemUuid }),
      )));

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
 * Route guard of the workspace's Edit view. The workspace's resolve makes
 * the infosystem's organization the current one; the transition names the
 * infosystem, whose own team may change it too.
 */
export const canUpdateCurrentInfosystems = (
  state: RootState,
  transition?: { params(): Record<string, any> },
) =>
  canWriteInfosystems(
    getUser(state),
    getCustomer(state)?.uuid,
    PermissionEnum.UPDATE_INFOSYSTEM,
    transition?.params()?.infosystem_uuid,
  );
