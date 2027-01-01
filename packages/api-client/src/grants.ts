// waldur-js-client is deliberately absent from this package's package.json:
// see requestHelpers.ts.
import { MePermission, rolesList, usersMeRetrieve } from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from './requestHelpers';

/** A role the user holds, as /users/me/ lists it. */
export type GrantedRole = Pick<
  MePermission,
  'scope_type' | 'scope_uuid' | 'role_name' | 'expiration_time'
> &
  Partial<Pick<MePermission, 'scope_name' | 'customer_uuid' | 'customer_name'>>;

/**
 * What the signed-in user may do, for client-side mirrors of the backend's
 * permission checks, so nobody is offered a button the backend would refuse.
 * Which roles carry a permission is each deployment's choice, so it is read
 * from /api/roles/, as the portal's own hasPermission does.
 */
export interface Grants {
  userUuid?: string;
  isStaff: boolean;
  /** Support staff: see everything, without staff's powers. */
  isSupport?: boolean;
  /** /users/me/'s roles, each with its expiry. */
  permissions: GrantedRole[];
  /** Role name → the permissions it carries. */
  roles: Map<string, Set<string>>;
  /** System role → what the deployment calls it. */
  roleNames?: Map<string, string>;
}

/**
 * Where a role may sit for a check to count it: `{ type: 'customer', uuid }`
 * for a role on an organisation, `{ type: 'global' }` for a site-wide one.
 * A `service_provider` role is matched by its provider's organisation
 * (`customer_uuid` in /users/me/), as the backend keys it.
 */
export interface GrantScope {
  type: string;
  uuid?: string | null;
}

/** Whether a role has not expired yet. */
export const isCurrentGrant = (grant: GrantedRole, now = Date.now()) =>
  !grant.expiration_time || new Date(grant.expiration_time).getTime() > now;

/** Whether a role sits on one of `scopes`, expired or not. */
export const isGrantInScope = (grant: GrantedRole, scopes: GrantScope[]) =>
  scopes.some((scope) => {
    if (grant.scope_type !== scope.type) {
      return false;
    }
    if (scope.type === 'global') {
      return true;
    }
    if (!scope.uuid) {
      return false;
    }
    return scope.type === 'service_provider'
      ? grant.customer_uuid === scope.uuid
      : grant.scope_uuid === scope.uuid;
  });

/**
 * Whether a current role on one of `scopes` carries `permission`. Staff
 * are not let through here: a caller that lets them do anything checks
 * `isStaff` itself, since some actions hold staff to the rules too.
 */
export const holdsPermission = (
  grants: Grants | undefined,
  permission: string,
  scopes: GrantScope[],
  now = Date.now(),
) =>
  Boolean(
    grants?.permissions.some(
      (grant) =>
        isCurrentGrant(grant, now) &&
        isGrantInScope(grant, scopes) &&
        grants.roles.get(grant.role_name)?.has(permission),
    ),
  );

/**
 * The user's roles and what each allows: /users/me/ and every role. A role
 * definition marked inactive still counts: the backend's has_permission
 * checks only that the user's assignment is active, so hiding its actions
 * here would refuse what the API allows.
 */
export const fetchGrants = async (): Promise<Grants> => {
  const [me, roles] = await Promise.all([
    usersMeRetrieve().then((response) => response.data),
    getAllPages((page) =>
      rolesList({
        query: {
          field: ['name', 'description', 'is_system_role', 'permissions'],
          page,
          page_size: MAX_PAGE_SIZE,
        },
      }),
    ),
  ]);
  return {
    userUuid: me?.uuid,
    isStaff: Boolean(me?.is_staff),
    isSupport: Boolean(me?.is_support),
    permissions: me?.permissions ?? [],
    roles: new Map(
      roles.map((role) => [role.name, new Set(role.permissions ?? [])]),
    ),
    roleNames: new Map(
      roles
        .filter((role) => role.is_system_role && role.description)
        .map((role) => [role.name, role.description]),
    ),
  };
};
