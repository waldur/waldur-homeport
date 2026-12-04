import { GrantScope, Grants, holdsPermission } from 'waldur-api-client';

/** The permissions the infosystem pages check, as the backend names them. */
export const INFOSYSTEM_PERMISSIONS = {
  CREATE: 'INFOSYSTEM.CREATE',
  UPDATE: 'INFOSYSTEM.UPDATE',
  DELETE: 'INFOSYSTEM.DELETE',
  CREATE_PERMISSION: 'INFOSYSTEM.CREATE_PERMISSION',
  REQUEST_DR_OPERATION: 'INFOSYSTEM.REQUEST_DR_OPERATION',
  APPROVE_DR_GATE: 'INFOSYSTEM.APPROVE_DR_GATE',
} as const;

/** Permissions a site-wide role never carries, whatever it lists, as on the
 * backend. */
const GLOBAL_DENIED = [
  'CUSTOMER.CREATE_PERMISSION',
  'CUSTOMER.DELETE_PERMISSION',
  'CUSTOMER.UPDATE_PERMISSION',
];

/**
 * May the user act on infosystems of the organization, or on one of them?
 * The API checks the permission on the infosystem itself (a role in its
 * team) and on its organization (a role on the organization, or a
 * site-wide one). A role in one of its projects lets the user see the
 * organization's infosystems, never change them.
 */
export const canWriteInfosystems = (
  grants: Grants | undefined,
  customerUuid: string | undefined | null,
  permission: string = INFOSYSTEM_PERMISSIONS.UPDATE,
  infosystemUuid?: string | null,
): boolean => {
  if (!grants || (!customerUuid && !infosystemUuid)) {
    return false;
  }
  if (grants.isStaff) {
    return true;
  }
  const scopes: GrantScope[] = [];
  if (!GLOBAL_DENIED.includes(permission)) {
    scopes.push({ type: 'global' });
  }
  if (customerUuid) {
    scopes.push({ type: 'customer', uuid: customerUuid });
  }
  if (infosystemUuid) {
    scopes.push({ type: 'infosystem', uuid: infosystemUuid });
  }
  return holdsPermission(grants, permission, scopes);
};

/**
 * May the user create an infosystem in some organization? The dialog asks
 * for the organization, where the permission is checked again.
 */
export const canCreateInfosystemsSomewhere = (grants: Grants | undefined) =>
  Boolean(grants?.isStaff) ||
  Boolean(
    grants?.permissions.some(
      ({ scope_type, role_name }) =>
        (scope_type === 'customer' || scope_type === 'global') &&
        grants.roles.get(role_name)?.has(INFOSYSTEM_PERMISSIONS.CREATE),
    ),
  );

/** Does the role carry the permission? For naming who may approve a gate. */
export const roleCarries = (
  grants: Grants | undefined,
  roleName: string,
  permission: string,
) => Boolean(grants?.roles.get(roleName)?.has(permission));
