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

const CREATE_CALL = 'CALL.CREATE';

/** A call managing organization, and the customer running it. */
export interface TemplateOrganization {
  uuid: string;
  customer_uuid: string;
}

/**
 * Mirrors the backend's gate on an organization's form templates: staff
 * keep every template, anyone else those of the organizations they may
 * create calls in (CALL.CREATE on the call managing organization or the
 * customer running it).
 */
export const maintainsTemplatesOf = (
  grants: Grants | undefined,
  organization: TemplateOrganization,
): boolean =>
  Boolean(grants?.isStaff) ||
  holdsPermission(grants, CREATE_CALL, [
    { type: 'call_organizer', uuid: organization.uuid },
    { type: 'customer', uuid: organization.customer_uuid },
  ]);
