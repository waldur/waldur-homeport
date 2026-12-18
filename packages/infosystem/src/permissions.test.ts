import { describe, expect, it } from 'vitest';
import { GrantedRole, Grants } from 'waldur-api-client';

import {
  canCreateInfosystemsSomewhere,
  canWriteInfosystems,
  INFOSYSTEM_PERMISSIONS,
} from './permissions';

const { UPDATE, CREATE } = INFOSYSTEM_PERMISSIONS;

const role = (fields: Partial<GrantedRole>): GrantedRole => ({
  role_name: 'OWNER',
  scope_type: 'customer',
  scope_uuid: 'org-1',
  expiration_time: null,
  ...fields,
});

const grantsOf = (...permissions: GrantedRole[]): Grants => ({
  isStaff: false,
  permissions,
  roles: new Map([
    ['OWNER', new Set([UPDATE, CREATE, 'CUSTOMER.CREATE_PERMISSION'])],
    ['VIEWER', new Set<string>()],
  ]),
});

describe('canWriteInfosystems', () => {
  it('counts a role on the organization, site-wide or on the infosystem', () => {
    expect(canWriteInfosystems(grantsOf(role({})), 'org-1')).toBe(true);
    expect(canWriteInfosystems(grantsOf(role({})), 'org-2')).toBe(false);
    expect(
      canWriteInfosystems(
        grantsOf(role({ scope_type: 'global', scope_uuid: null })),
        'org-2',
      ),
    ).toBe(true);
    expect(
      canWriteInfosystems(
        grantsOf(role({ scope_type: 'infosystem', scope_uuid: 'is-1' })),
        'org-2',
        UPDATE,
        'is-1',
      ),
    ).toBe(true);
  });

  it('does not count a project role, a role without the permission or an expired one', () => {
    expect(
      canWriteInfosystems(
        grantsOf(role({ scope_type: 'project', scope_uuid: 'org-1' })),
        'org-1',
      ),
    ).toBe(false);
    expect(
      canWriteInfosystems(grantsOf(role({ role_name: 'VIEWER' })), 'org-1'),
    ).toBe(false);
    expect(
      canWriteInfosystems(
        grantsOf(role({ expiration_time: '2000-01-01T00:00:00Z' })),
        'org-1',
      ),
    ).toBe(false);
  });

  it('never lets a site-wide role carry what the backend denies it', () => {
    expect(
      canWriteInfosystems(
        grantsOf(role({ scope_type: 'global', scope_uuid: null })),
        'org-1',
        'CUSTOMER.CREATE_PERMISSION',
      ),
    ).toBe(false);
  });

  it('lets staff through, but only for a named organization or infosystem', () => {
    const staff = { ...grantsOf(), isStaff: true };
    expect(canWriteInfosystems(staff, 'org-1')).toBe(true);
    expect(canWriteInfosystems(staff, undefined)).toBe(false);
    expect(canWriteInfosystems(undefined, 'org-1')).toBe(false);
  });
});

describe('canCreateInfosystemsSomewhere', () => {
  it('needs a role on an organization or site-wide that may create one', () => {
    expect(canCreateInfosystemsSomewhere(grantsOf(role({})))).toBe(true);
    expect(
      canCreateInfosystemsSomewhere(grantsOf(role({ role_name: 'VIEWER' }))),
    ).toBe(false);
    expect(
      canCreateInfosystemsSomewhere({ ...grantsOf(), isStaff: true }),
    ).toBe(true);
  });
});
