import { Grants, holdsPermission } from 'waldur-api-client';
import { ProtectedCall } from 'waldur-js-client';

const UPDATE_CALL = 'CALL.UPDATE';

/**
 * Mirrors the backend's gate on changing a call, as the portal's
 * `canUpdateCall` does: CALL.UPDATE on the call or its managing organization.
 */
export const canUpdateCall = (
  grants: Grants | undefined,
  call: Pick<ProtectedCall, 'uuid' | 'manager_uuid'>,
): boolean =>
  Boolean(grants?.isStaff) ||
  holdsPermission(grants, UPDATE_CALL, [
    { type: 'global' },
    { type: 'call', uuid: call.uuid },
    { type: 'call_organizer', uuid: call.manager_uuid },
  ]);
