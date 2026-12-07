import { useQuery } from '@tanstack/react-query';
import {
  fetchGrants,
  Grants,
  holdsPermission,
  isCurrentGrant,
} from 'waldur-api-client';

export const CREATE_PROJECT = 'PROJECT.CREATE';

export type ProjectCreateGrants = Grants;

/**
 * Whether the user may create a project in the organisation: staff always;
 * anyone else through a current role, on the organisation or site-wide,
 * whose permissions include PROJECT.CREATE, as the backend decides it.
 */
export const canCreateProject = (
  grants: ProjectCreateGrants | undefined,
  customerUuid: string | undefined,
  now = Date.now(),
) =>
  Boolean(grants?.isStaff) ||
  Boolean(
    customerUuid &&
    holdsPermission(
      grants,
      CREATE_PROJECT,
      [{ type: 'global' }, { type: 'customer', uuid: customerUuid }],
      now,
    ),
  );

/** The user's roles and what each allows, for `canCreateProject`. */
export const useProjectCreateGrants = () =>
  useQuery({
    queryKey: ['waldur-projects', 'grants'],
    queryFn: fetchGrants,
    staleTime: 5 * 60_000,
  });

/** Whether the user may create a project in the organisation; false while
 * that is not known yet. */
export const useCanCreateProject = (customerUuid: string | undefined) => {
  const grants = useProjectCreateGrants();
  return canCreateProject(grants.data, customerUuid);
};

/**
 * The organisations the user may create a project in through a role on
 * them, by name: so someone who owns an organisation but is in none of its
 * projects yet can still create the first one. Site-wide grants and staff
 * name no organisation; their organisations come from the projects.
 */
export const creatableCustomers = (
  grants: ProjectCreateGrants | undefined,
  now = Date.now(),
): { id: string; name: string }[] => {
  const byId = new Map<string, { id: string; name: string }>();
  for (const grant of grants?.permissions ?? []) {
    if (
      grant.scope_type === 'customer' &&
      grant.scope_uuid &&
      isCurrentGrant(grant, now) &&
      grants.roles.get(grant.role_name)?.has(CREATE_PROJECT) &&
      !byId.has(grant.scope_uuid)
    ) {
      byId.set(grant.scope_uuid, {
        id: grant.scope_uuid,
        name: grant.scope_name || grant.scope_uuid,
      });
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
};

/** `creatableCustomers` for the signed-in user; empty while loading. */
export const useCreatableCustomers = () => {
  const grants = useProjectCreateGrants();
  return creatableCustomers(grants.data);
};

/** Organisations from several sources, once each, by name. */
export const mergeOrganizations = (
  ...lists: { id: string; name: string }[][]
): { id: string; name: string }[] => {
  const byId = new Map<string, { id: string; name: string }>();
  for (const item of lists.flat()) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
};
