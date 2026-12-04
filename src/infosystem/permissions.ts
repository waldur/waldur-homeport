import { User } from 'waldur-js-client';

import { Grants } from 'waldur-api-client';
import {
  canCreateInfosystemsSomewhere as canCreateSomewhere,
  canWriteInfosystems as canWrite,
} from 'waldur-infosystem';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { RootState } from '@/store/reducers';
import { getCustomer, getUser } from '@/workspace/selectors';

type PermissionUser = Pick<User, 'is_staff' | 'permissions'>;

/** What each role carries, from the roles the server sent at start. */
const getRoles = (): Grants['roles'] =>
  new Map(
    (ENV.roles || []).map((role) => [role.name, new Set(role.permissions)]),
  );

/** The signed-in user as the shared checks read them (waldur-infosystem). */
const toGrants = (user: PermissionUser | undefined): Grants | undefined =>
  user
    ? {
        isStaff: Boolean(user.is_staff),
        permissions: user.permissions ?? [],
        roles: getRoles(),
      }
    : undefined;

/**
 * May the user act on infosystems of the organization, or on one of them?
 * See waldur-infosystem's canWriteInfosystems, which the micro-apps share.
 */
export const canWriteInfosystems = (
  user: PermissionUser | undefined,
  customerUuid: string | undefined | null,
  permission: string = PermissionEnum.UPDATE_INFOSYSTEM,
  infosystemUuid?: string | null,
): boolean =>
  canWrite(toGrants(user), customerUuid, permission, infosystemUuid);

/**
 * May the user create an infosystem in some organization? The dialog asks for
 * the organization, where the permission is checked again.
 */
export const canCreateInfosystemsSomewhere = (
  user: PermissionUser | undefined,
): boolean => canCreateSomewhere(toGrants(user));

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
