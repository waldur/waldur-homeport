import { User } from 'waldur-js-client';

import { PermissionEnum } from '@/permissions/enums';
import {
  hasConsumerPermission,
  hasPermission,
} from '@/permissions/hasPermission';

interface ResourceTeamScope {
  scope: 'resource' | 'resource_project';
  /** The resource's uuid, or the resource project's for that scope. */
  scopeUuid: string;
  projectUuid?: string;
  customerUuid?: string;
}

type TeamAction = 'create' | 'update' | 'delete';

const TEAM_PERMISSIONS: Record<
  ResourceTeamScope['scope'],
  Record<TeamAction, string>
> = {
  resource: {
    create: PermissionEnum.CREATE_RESOURCE_PERMISSION,
    update: PermissionEnum.UPDATE_RESOURCE_PERMISSION,
    delete: PermissionEnum.DELETE_RESOURCE_PERMISSION,
  },
  resource_project: {
    create: PermissionEnum.CREATE_RESOURCE_PROJECT_PERMISSION,
    update: PermissionEnum.UPDATE_RESOURCE_PROJECT_PERMISSION,
    delete: PermissionEnum.DELETE_RESOURCE_PROJECT_PERMISSION,
  },
};

/**
 * Does the user hold the team permission for `action` on this resource or
 * resource project? It counts when held on the project or organization, and
 * also when held on the scope itself: a manager whose only role is on the
 * resource (or on the resource project) manages its team without being on
 * the project. A role on the resource does not reach its resource projects,
 * as on the backend, which accepts the permission on the organization or the
 * scope.
 */
const hasResourceTeamPermission = (
  user: Pick<User, 'is_staff' | 'permissions'>,
  action: TeamAction,
  { scope, scopeUuid, projectUuid, customerUuid }: ResourceTeamScope,
): boolean =>
  Boolean(
    hasPermission(user, {
      permission: TEAM_PERMISSIONS[scope][action],
      projectId: projectUuid,
      customerId: customerUuid,
      ...(scope === 'resource_project'
        ? { resourceProjectId: scopeUuid }
        : { resourceId: scopeUuid }),
    }),
  );

/** May the user grant roles on this resource or resource project? */
export const canManageResourceTeam = (
  user: Pick<User, 'is_staff' | 'permissions'>,
  target: ResourceTeamScope,
): boolean => hasResourceTeamPermission(user, 'create', target);

/**
 * Which actions may the user take on a role of `memberUuid` in this scope?
 * Update expiration needs the update permission, removal the delete one. The
 * backend refuses a change to one's own role unless the permission is held
 * on the organization (staff pass that check too), so on their own row
 * everyone else gets neither.
 */
export const getTeamRoleActions = (
  user: Pick<User, 'uuid' | 'is_staff' | 'permissions'>,
  target: ResourceTeamScope & { memberUuid?: string },
): { canUpdate: boolean; canDelete: boolean } => {
  const isOwnRow =
    !!target.memberUuid && !!user?.uuid && target.memberUuid === user.uuid;
  const allowed = (action: TeamAction) =>
    hasResourceTeamPermission(user, action, target) &&
    (!isOwnRow ||
      hasConsumerPermission(user, {
        permission: TEAM_PERMISSIONS[target.scope][action],
        customerId: target.customerUuid,
      }));
  return { canUpdate: allowed('update'), canDelete: allowed('delete') };
};

/**
 * May the user pick an existing user to assign? Only when they manage the
 * team from the organization or the project: those roles let them see the
 * organization's users or the project team. A manager whose only role is on
 * the resource or resource project sees no one else, so the picker would
 * offer only themselves, and granting oneself a role is refused. They invite
 * by email instead.
 */
export const canAssignExistingUsers = (
  user: Pick<User, 'is_staff' | 'permissions'>,
  { scope, projectUuid, customerUuid }: Omit<ResourceTeamScope, 'scopeUuid'>,
): boolean =>
  Boolean(
    hasPermission(user, {
      permission:
        scope === 'resource_project'
          ? PermissionEnum.CREATE_RESOURCE_PROJECT_PERMISSION
          : PermissionEnum.CREATE_RESOURCE_PERMISSION,
      projectId: projectUuid,
      customerId: customerUuid,
    }),
  );
