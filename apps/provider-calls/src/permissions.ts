import { Grants, holdsPermission } from 'waldur-api-client';
import { useGrants } from 'waldur-shell';

/**
 * Client-side mirrors of the backend's gates on the provider's actions, so a
 * member whose role cannot act is not offered a button the backend would
 * refuse. Roles are configurable per deployment, so what a role grants is
 * read from /api/roles/, as the portal's own hasPermission does.
 */
export const ACCEPT_CALL_REQUEST = 'OFFERING.ACCEPT_CALL_REQUEST';
export const APPROVE_ORDER = 'ORDER.APPROVE';
export const REJECT_ORDER = 'ORDER.REJECT';

/** Where a grant may sit for the gate to count it (permission_factory's sources). */
export interface Scopes {
  /** A role on the offering itself. */
  offeringUuid?: string;
  /** A role on the offering's organisation. */
  customerUuid?: string;
  /** Also a role on that organisation's service provider (orders only). */
  serviceProvider?: boolean;
}

export type { Grants };

/**
 * Whether the user may act: staff always; anyone else through a current
 * role, site-wide or on one of `scopes`, whose permissions include it.
 */
export const can = (
  grants: Grants | undefined,
  permission: string,
  scopes: Scopes,
): boolean =>
  Boolean(grants?.isStaff) ||
  holdsPermission(grants, permission, [
    { type: 'global' },
    { type: 'offering', uuid: scopes.offeringUuid },
    { type: 'customer', uuid: scopes.customerUuid },
    ...(scopes.serviceProvider
      ? [{ type: 'service_provider', uuid: scopes.customerUuid }]
      : []),
  ]);

export { useGrants };
