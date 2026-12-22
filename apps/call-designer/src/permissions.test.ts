import { describe, expect, it } from 'vitest';
import { Grants } from 'waldur-api-client';

import { canUpdateCall, maintainsTemplatesOf } from './permissions';

const call = { uuid: 'call-1', manager_uuid: 'organizer-1' };

const grants = (
  role_name: string,
  scope_type: string,
  scope_uuid: string,
): Grants => ({
  isStaff: false,
  permissions: [{ role_name, scope_type, scope_uuid, expiration_time: null }],
  roles: new Map([
    ['EDITOR', new Set(['CALL.UPDATE'])],
    ['CALL.REVIEWER', new Set(['CALL.LIST'])],
  ]),
});

describe('canUpdateCall', () => {
  it('accepts CALL.UPDATE on the call, its managing organization or site-wide', () => {
    expect(canUpdateCall(grants('EDITOR', 'call', 'call-1'), call)).toBe(true);
    expect(
      canUpdateCall(grants('EDITOR', 'call_organizer', 'organizer-1'), call),
    ).toBe(true);
    expect(canUpdateCall(grants('EDITOR', 'global', 'site'), call)).toBe(true);
  });

  it('refuses the permission held elsewhere, or a role without it', () => {
    expect(canUpdateCall(grants('EDITOR', 'call', 'call-2'), call)).toBe(false);
    expect(
      canUpdateCall(grants('EDITOR', 'call_organizer', 'organizer-2'), call),
    ).toBe(false);
    expect(canUpdateCall(grants('CALL.REVIEWER', 'call', 'call-1'), call)).toBe(
      false,
    );
    expect(canUpdateCall(undefined, call)).toBe(false);
  });

  it('lets staff update any call', () => {
    expect(
      canUpdateCall({ isStaff: true, permissions: [], roles: new Map() }, call),
    ).toBe(true);
  });
});

describe('maintainsTemplatesOf', () => {
  const organization = { uuid: 'organizer-1', customer_uuid: 'customer-1' };
  const creator = (scope_type: string, scope_uuid: string): Grants => ({
    isStaff: false,
    permissions: [
      { role_name: 'CREATOR', scope_type, scope_uuid, expiration_time: null },
    ],
    roles: new Map([['CREATOR', new Set(['CALL.CREATE'])]]),
  });

  it('accepts CALL.CREATE on the organization or its customer, and staff', () => {
    expect(
      maintainsTemplatesOf(
        creator('call_organizer', 'organizer-1'),
        organization,
      ),
    ).toBe(true);
    expect(
      maintainsTemplatesOf(creator('customer', 'customer-1'), organization),
    ).toBe(true);
    expect(
      maintainsTemplatesOf(
        { isStaff: true, permissions: [], roles: new Map() },
        organization,
      ),
    ).toBe(true);
  });

  it('refuses CALL.CREATE elsewhere, and CALL.UPDATE alone', () => {
    expect(
      maintainsTemplatesOf(
        creator('call_organizer', 'organizer-2'),
        organization,
      ),
    ).toBe(false);
    expect(
      maintainsTemplatesOf(grants('EDITOR', 'call', 'call-1'), organization),
    ).toBe(false);
    expect(maintainsTemplatesOf(undefined, organization)).toBe(false);
  });
});
