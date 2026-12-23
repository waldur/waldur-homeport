import { describe, expect, it } from 'vitest';

import {
  canManageProjectCostPolicies,
  canSeeProjectCostPolicies,
} from './projectCostPolicyAccess';

const project = (visibility: string, is_removed = false) =>
  ({
    uuid: 'p',
    customer_uuid: 'c',
    customer_project_billing_visibility: visibility,
    is_removed,
  }) as any;

const withRole = (scope_type: string, role_name: string) =>
  ({
    permissions: [
      {
        scope_type,
        scope_uuid: scope_type === 'customer' ? 'c' : 'p',
        role_name,
        customer_uuid: 'c',
      },
    ],
  }) as any;

const users = {
  staff: { is_staff: true, permissions: [] } as any,
  owner: withRole('customer', 'CUSTOMER.OWNER'),
  reader: withRole('customer', 'CUSTOMER.READER'),
  manager: withRole('project', 'PROJECT.MANAGER'),
  // A role a deployment defined itself.
  deputy: withRole('project', 'PROJECT.DEPUTY'),
  member: withRole('project', 'PROJECT.MEMBER'),
};

describe('project cost policy access', () => {
  it.each([
    ['staff', true, true, true, true],
    ['owner', true, true, true, true],
    ['reader', true, true, false, false],
    ['manager', true, true, false, false],
    ['deputy', true, false, false, false],
    ['member', true, false, false, false],
  ])(
    '%s: all %s, managers %s, none %s, manages %s',
    (name, all, managers, none, manages) => {
      const user = users[name];
      expect(canSeeProjectCostPolicies(user, project('all'))).toBe(all);
      expect(canSeeProjectCostPolicies(user, project('managers'))).toBe(
        managers,
      );
      expect(canSeeProjectCostPolicies(user, project('none'))).toBe(none);
      expect(canManageProjectCostPolicies(user, project('all'))).toBe(manages);
    },
  );

  it('leaves the policies of a removed project alone', () => {
    expect(
      canManageProjectCostPolicies(users.owner, project('all', true)),
    ).toBe(false);
  });
});
