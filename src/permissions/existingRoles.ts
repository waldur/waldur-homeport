import { UserRoleDetails } from 'waldur-js-client';

import {
  ExistingRoleHit,
  getExistingRoleFeedback as getFeedback,
  isExistingRoleBlocking as isBlocking,
} from 'waldur-projects';

import { ENV } from '@/core/config';

// The rules live in waldur-projects; here they get the deployment's settings.
export {
  getWarningSignature,
  mapExistingRoleResponse,
  shouldHoldForWarnings,
} from 'waldur-projects';
export type { ExistingRoleHit } from 'waldur-projects';

export const isMultipleRolesPerScopeDisabled = (): boolean =>
  Boolean(ENV.plugins.WALDUR_CORE?.INVITATION_DISABLE_MULTIPLE_ROLES);

/**
 * list_users reports the role's enum name (PROJECT.ADMIN, or PROJECT.acme.ADMIN
 * for an organization clone), which is not what a person should be shown, so
 * resolve the deployment's description the way the role picker does.
 */
const getRoleLabel = (roleUuid: string, roleName: string): string => {
  const role = ENV.roles?.find((item) => item.uuid === roleUuid);
  return role?.description || roleName;
};

export const mapUserRoleDetails = (
  permissions: UserRoleDetails[] | undefined,
  requestedRoleUuid: string,
): ExistingRoleHit[] =>
  (permissions ?? []).map((permission) => ({
    email: permission.user_email,
    roleUuid: requestedRoleUuid,
    existingRoleUuid: permission.role_uuid,
    existingRoleName: getRoleLabel(permission.role_uuid, permission.role_name),
    isSameRole: permission.role_uuid === requestedRoleUuid,
  }));

export const isExistingRoleBlocking = (hit: ExistingRoleHit) =>
  isBlocking(hit, isMultipleRolesPerScopeDisabled());

export const getExistingRoleFeedback = (hits: ExistingRoleHit[]) =>
  getFeedback(hits, isMultipleRolesPerScopeDisabled());
