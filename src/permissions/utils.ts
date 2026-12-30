import { User, rolesList } from 'waldur-js-client';

import { filterRolesByType } from 'waldur-projects';

import { ENV } from '@/core/config';
import { createLoadOptions } from '@/form/select';
import { translate } from '@/i18n';

import { PermissionMap, RoleEnum } from './enums';
import { hasPermission } from './hasPermission';
import { PermissionRequest, Role, RoleType } from './types';

export {
  filterRolesByType,
  formatRoleLabel,
  formatRoleType,
  getRoleQualifier,
  getRoleQualifiers,
} from 'waldur-projects';

export const roleAutocomplete = createLoadOptions(rolesList, 'name', {
  field: ['uuid', 'name', 'description'],
});

export const getRoles = (types: RoleType[]) =>
  filterRolesByType(ENV.roles, types);

/**
 * Map role name to its human-readable label, for rendering a stored list of
 * role names (which is what the role-valued offering options hold) without
 * looking each one up again.
 */
export const getRoleLabels = (roles: Role[]): Record<string, string> =>
  Object.fromEntries(
    roles.map((role) => [role.name, role.description || role.name]),
  );

type GrantScope = Pick<
  PermissionRequest,
  'customerId' | 'projectId' | 'callOrganizerId' | 'scopeId'
>;

/**
 * Keep only roles the acting user may actually grant in the given scope, based
 * on the create-permission required for each role's scope (PermissionMap).
 * Works on any role array so it can be applied to organization-scoped role
 * lists as well as the global one.
 */
export const filterGrantableRoles = (
  roles: Role[],
  user: Pick<User, 'is_staff' | 'permissions'>,
  scope: GrantScope,
): Role[] => {
  let projectCeiling: Set<string> | null | undefined;
  return roles.filter((role) => {
    const permission = PermissionMap[role.content_type];
    // No known grant-permission for this scope type — don't hide it; the
    // backend remains the authority.
    if (!permission) return true;
    if (!hasPermission(user, { permission, ...scope })) return false;
    if (role.content_type !== 'project') return true;
    if (projectCeiling === undefined) {
      projectCeiling = getProjectRoleCeiling(roles, user, scope);
    }
    return (
      !projectCeiling ||
      (role.permissions ?? []).every((name) => projectCeiling.has(name))
    );
  });
};

/**
 * Mirrors the backend's guard_project_role_escalation: whoever manages a
 * project's team through a role on the project itself grants no role allowing
 * more than their own (a principal investigator adds collaborators, not a
 * project manager). Returns the permissions their project roles hold, or null
 * when nothing narrows them -- staff, someone managing the team through the
 * organization, or a held role whose permissions are not known here, which the
 * backend decides.
 */
const getProjectRoleCeiling = (
  roles: Role[],
  user: Pick<User, 'is_staff' | 'permissions'>,
  scope: GrantScope,
): Set<string> | null => {
  if (!scope.projectId || user.is_staff) return null;
  if (
    scope.customerId &&
    hasPermission(user, {
      permission: PermissionMap.project,
      customerId: scope.customerId,
    })
  ) {
    return null;
  }
  const held = (user.permissions ?? []).filter(
    (grant) =>
      grant.scope_type === 'project' && grant.scope_uuid === scope.projectId,
  );
  if (!held.length) return null;
  const known = [...roles, ...ENV.roles];
  const ceiling = new Set<string>();
  for (const grant of held) {
    const role = known.find(
      (candidate) =>
        candidate.name === grant.role_name &&
        candidate.content_type === 'project',
    );
    if (!role?.permissions) return null;
    role.permissions.forEach((name) => ceiling.add(name));
  }
  return ceiling;
};

/**
 * Roles of the given types that the acting user may actually grant. Prevents
 * offering a role the backend would then 403 on (e.g. an owner being shown
 * "Call organizer" but denied the grant).
 */
export const getGrantableRoles = (
  types: RoleType[],
  user: Pick<User, 'is_staff' | 'permissions'>,
  scope: GrantScope,
): Role[] => filterGrantableRoles(getRoles(types), user, scope);

export const getProjectRoles = () => getRoles(['project']);

export const getCustomerRoles = () => getRoles(['customer']);

export const getProposalRoles = () => getRoles(['proposal']);

/**
 * The role a member currently holds, for pre-filling an edit form. Searches the
 * whole cache rather than getRoles, and falls back to a role built from the
 * name: a deactivated role, or an organization clone created after page load,
 * is still the member's role, and the backend accepts updating its expiration.
 * Pass the description when the permission carries one, so an uncached role
 * reads as a label rather than a machine name.
 */
export const getHeldRole = (
  roleName: string | null | undefined,
  contentType: RoleType,
  description?: string,
): Role | undefined =>
  roleName
    ? (ENV.roles.find(
        (role) => role.name === roleName && role.content_type === contentType,
      ) ??
      ({
        name: roleName,
        description: description || roleName,
        content_type: contentType,
      } as Role))
    : undefined;

const ROLE_MAP = {
  owner: RoleEnum.CUSTOMER_OWNER,
  service_manager: RoleEnum.CUSTOMER_MANAGER,
  manager: RoleEnum.PROJECT_MANAGER,
  admin: RoleEnum.PROJECT_ADMIN,
  member: RoleEnum.PROJECT_MEMBER,
  // these are used in event context
  Owner: RoleEnum.CUSTOMER_OWNER,
  Manager: RoleEnum.PROJECT_MANAGER,
  Administrator: RoleEnum.PROJECT_ADMIN,
  Member: RoleEnum.PROJECT_MEMBER,
};

/**
 * Human-readable label for a role name. Pass the content type when the name is
 * known to belong to one scope, so a same-named role of another scope is not
 * picked up. A role missing from the cache (deactivated, or private to another
 * organization) falls back to the supplied description, then the raw name,
 * rather than rendering as blank.
 */
export const formatRole = (
  name: string | null | undefined,
  contentType?: RoleType,
  description?: string,
): string | undefined => {
  if (!name) {
    return undefined;
  }
  const matches = (roleName: string) =>
    ENV.roles.find(
      (role) =>
        role.name === roleName &&
        (!contentType || role.content_type === contentType),
    );
  const role = (ROLE_MAP[name] && matches(ROLE_MAP[name])) || matches(name);
  return role?.description || role?.name || description || name;
};

/** A grant's scope as people read it: the site scope has no name of its own. */
export const formatScopeName = (grant: {
  scope_type?: string;
  scope_name?: string;
}) =>
  grant.scope_type === 'global' ? translate('Entire site') : grant.scope_name;

/**
 * Returns a descriptive tooltip for disabled permission-gated actions.
 * Looks up ENV.roles to find which roles have the required permission.
 */
export const getPermissionDisabledTooltip = (
  permission: string | string[],
  scopeTypes: RoleType[] = ['project', 'customer'],
): string => {
  const permissions = Array.isArray(permission) ? permission : [permission];
  const roles = ENV.roles
    .filter(
      (role) =>
        scopeTypes.includes(role.content_type as RoleType) &&
        role.is_active &&
        role.permissions?.some((p) => permissions.includes(p)),
    )
    .map((role) => role.description || role.name);

  if (roles.length > 0) {
    return translate('This action is available for: {roles}.', {
      roles: roles.join(', '),
    });
  }
  return translate(
    "You don't have enough privileges to perform this operation.",
  );
};
