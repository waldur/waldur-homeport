import { describe, expect, it } from 'vitest';

import {
  approvalRules,
  can,
  MANAGE_POWER,
  nameList,
  TERMINATE,
} from './approval';

// The demo deployment's roles, as /api/roles/ reports them.
const roles = [
  { name: 'CUSTOMER.OWNER', permissions: ['ORDER.APPROVE', 'ORDER.CREATE'] },
  {
    name: 'PROJECT.MANAGER',
    permissions: [
      'ORDER.APPROVE_PRIVATE',
      'ORDER.CREATE',
      'OPENSTACK_INSTANCE.MANAGE_POWER',
      'RESOURCE.TERMINATE',
    ],
  },
  { name: 'PROJECT.MEMBER', permissions: ['ORDER.CREATE'] },
];
const project = { uuid: 'p1', customer_uuid: 'c1' };
const people = [
  {
    user_uuid: 'owner',
    user_full_name: 'Organization Owner',
    role_name: 'CUSTOMER.OWNER',
  },
  {
    user_uuid: 'manager',
    user_full_name: 'Project Manager',
    role_name: 'PROJECT.MANAGER',
  },
  {
    user_uuid: 'member',
    user_full_name: 'Project Member',
    role_name: 'PROJECT.MEMBER',
  },
];
const me = (uuid: string, role: string, scope: string) => ({
  uuid,
  permissions: [{ role_name: role, scope_uuid: scope }],
});

describe('approvalRules', () => {
  it('names the people whose role approves orders', () => {
    expect(
      approvalRules({
        roles,
        people,
        me: me('member', 'PROJECT.MEMBER', 'p1'),
        project,
      }),
    ).toMatchObject({
      approverNames: ['Organization Owner'],
      skipsApproval: false,
    });
  });

  it('lets a project manager create a VM without approval', () => {
    expect(
      approvalRules({
        roles,
        people,
        me: me('manager', 'PROJECT.MANAGER', 'p1'),
        project,
      }).skipsApproval,
    ).toBe(true);
  });

  it('does not count a role held in another project', () => {
    expect(
      approvalRules({
        roles,
        people,
        me: me('manager', 'PROJECT.MANAGER', 'p2'),
        project,
      }).skipsApproval,
    ).toBe(false);
  });

  it('leaves the current user and expired roles out of the approvers', () => {
    expect(
      approvalRules({
        roles,
        people: [
          ...people,
          {
            user_uuid: 'old',
            user_full_name: 'Former Owner',
            role_name: 'CUSTOMER.OWNER',
            expiration_time: '2020-01-01T00:00:00Z',
          },
        ],
        me: me('owner', 'CUSTOMER.OWNER', 'c1'),
        project,
      }).approverNames,
    ).toEqual([]);
  });
});

describe('nameList', () => {
  it('joins names the way a sentence does', () => {
    expect(nameList(['Ann'], 'or', 'and {count} more')).toBe('Ann');
    expect(nameList(['Ann', 'Bo'], 'or', 'and {count} more')).toBe('Ann or Bo');
    expect(nameList(['Ann', 'Bo', 'Cy'], 'or', 'and {count} more')).toBe(
      'Ann, Bo or Cy',
    );
    expect(nameList(['A', 'B', 'C', 'D', 'E'], 'or', 'and {count} more')).toBe(
      'A, B, C and 2 more',
    );
  });
});

describe('can', () => {
  it('reads what the user may do from their roles here', () => {
    const asManager = approvalRules({
      roles,
      people,
      me: me('manager', 'PROJECT.MANAGER', 'p1'),
      project,
    });
    const asMember = approvalRules({
      roles,
      people,
      me: me('member', 'PROJECT.MEMBER', 'p1'),
      project,
    });
    expect(can(asManager, MANAGE_POWER)).toBe(true);
    expect(can(asManager, TERMINATE)).toBe(true);
    expect(can(asMember, MANAGE_POWER)).toBe(false);
    expect(can(asMember, TERMINATE)).toBe(false);
    expect(can(undefined, MANAGE_POWER)).toBe(false);
  });

  it('lets staff do everything', () => {
    expect(can({ held: [], isStaff: true }, TERMINATE)).toBe(true);
  });
});
