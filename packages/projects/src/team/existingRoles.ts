import { translate } from 'waldur-i18n-runtime';
import { InvitationExistingRole } from 'waldur-js-client';

/**
 * A role the person already holds in the scope we are about to grant a role in.
 * `roleUuid` is the role being requested, `existingRole*` the one already held.
 */
export interface ExistingRoleHit {
  email?: string;
  roleUuid: string;
  /** The project the role was checked in, when the requested role is project-scoped. */
  projectUuid?: string;
  existingRoleUuid: string;
  existingRoleName: string;
  isSameRole: boolean;
}

export interface ExistingRoleFeedback {
  blocking: boolean;
  message: string;
}

/**
 * The invitation duplicate check resolves invitees by email, so its entries
 * already carry a display label; unlike list_users it needs no local lookup.
 */
export const mapExistingRoleResponse = (
  items: InvitationExistingRole[] | undefined,
): ExistingRoleHit[] =>
  (items ?? []).map((item) => ({
    email: item.email,
    roleUuid: item.role,
    existingRoleUuid: item.existing_role,
    existingRoleName: item.existing_role_description || item.existing_role_name,
    isSameRole: item.is_same_role,
  }));

/**
 * Severity mirrors the two backend guards, only one of which is flag-gated:
 * the same role is rejected by validate_role_grant unconditionally, while a
 * different role in the same scope is rejected only when
 * INVITATION_DISABLE_MULTIPLE_ROLES is on. Everything else is legitimate
 * multi-role usage and must not block the form. `onlyOneRole` is that setting.
 */
export const getExistingRoleMessage = (
  hit: ExistingRoleHit,
  onlyOneRole: boolean,
): string => {
  if (hit.isSameRole) {
    return translate(
      'User already has this role in this scope. Update their existing role instead.',
    );
  }
  const role = hit.existingRoleName;
  if (onlyOneRole) {
    return translate(
      'User already has the "{role}" role in this scope. Only one role per scope is allowed.',
      { role },
    );
  }
  return translate('User already has the "{role}" role in this scope.', {
    role,
  });
};

export const isExistingRoleBlocking = (
  hit: ExistingRoleHit,
  onlyOneRole: boolean,
): boolean => hit.isSameRole || onlyOneRole;

/**
 * Identifies a set of warnings so the caller can tell a set it has already put
 * on screen from a new one. Sorted, because the duplicate check queries each
 * scope in parallel and collects the answers in whatever order they arrive.
 */
export const getWarningSignature = (hits: ExistingRoleHit[]): string =>
  hits
    .map(
      (hit) =>
        `${hit.email}\0${hit.roleUuid}\0${hit.projectUuid ?? ''}\0${hit.existingRoleUuid}`,
    )
    .sort()
    .join('|');

/**
 * Whether the invitation dialog should stay on the row list instead of
 * advancing. Warnings are rendered next to the rows, so advancing immediately
 * would unmount them and the inviter would never see what they were told.
 * Acknowledging means they have been shown once; the next Continue proceeds.
 */
export const shouldHoldForWarnings = (
  warningHits: ExistingRoleHit[],
  acknowledgedSignature: string,
): boolean =>
  warningHits.length > 0 &&
  getWarningSignature(warningHits) !== acknowledgedSignature;

export const getExistingRoleFeedback = (
  hits: ExistingRoleHit[],
  onlyOneRole: boolean,
): ExistingRoleFeedback | null => {
  // The same role is the louder of the two, so it wins when both are present.
  const hit = hits.find((item) => item.isSameRole) ?? hits[0];
  if (!hit) {
    return null;
  }
  return {
    blocking: isExistingRoleBlocking(hit, onlyOneRole),
    message: getExistingRoleMessage(hit, onlyOneRole),
  };
};
