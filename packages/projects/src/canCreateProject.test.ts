import { describe, expect, it } from 'vitest';

import {
  canCreateProject,
  creatableCustomers,
  mergeOrganizations,
  ProjectCreateGrants,
} from './canCreateProject';

const grants = (
  permissions: ProjectCreateGrants['permissions'],
  isStaff = false,
): ProjectCreateGrants => ({
  isStaff,
  permissions,
  roles: new Map([
    ['CUSTOMER.OWNER', new Set(['PROJECT.CREATE'])],
    ['PROJECT.MEMBER', new Set(['PROJECT.LIST'])],
  ]),
});

describe('canCreateProject', () => {
  it('lets staff create anywhere', () => {
    expect(canCreateProject(grants([], true), 'o1')).toBe(true);
  });

  it('follows a role on the organisation that carries PROJECT.CREATE', () => {
    const owner = grants([
      { scope_type: 'customer', scope_uuid: 'o1', role_name: 'CUSTOMER.OWNER' },
    ]);
    expect(canCreateProject(owner, 'o1')).toBe(true);
    expect(canCreateProject(owner, 'o2')).toBe(false);
  });

  it('refuses a role without it, an expired one, and no organisation', () => {
    expect(
      canCreateProject(
        grants([
          {
            scope_type: 'project',
            scope_uuid: 'p1',
            role_name: 'PROJECT.MEMBER',
          },
        ]),
        'o1',
      ),
    ).toBe(false);
    expect(
      canCreateProject(
        grants([
          {
            scope_type: 'customer',
            scope_uuid: 'o1',
            role_name: 'CUSTOMER.OWNER',
            expiration_time: '2000-01-01T00:00:00Z',
          },
        ]),
        'o1',
      ),
    ).toBe(false);
    expect(canCreateProject(grants([]), undefined)).toBe(false);
  });

  it('follows a site-wide role that carries it', () => {
    expect(
      canCreateProject(
        grants([
          { scope_type: 'global', scope_uuid: '', role_name: 'CUSTOMER.OWNER' },
        ]),
        'o1',
      ),
    ).toBe(true);
  });
});

describe('creatableCustomers', () => {
  it('names the organisations an owner may create a project in, with no project yet', () => {
    const owner = grants([
      {
        scope_type: 'customer',
        scope_uuid: 'o2',
        scope_name: 'Research Lab',
        role_name: 'CUSTOMER.OWNER',
      },
      {
        scope_type: 'customer',
        scope_uuid: 'o1',
        scope_name: 'Demo Organization',
        role_name: 'CUSTOMER.OWNER',
      },
      {
        scope_type: 'project',
        scope_uuid: 'p1',
        scope_name: 'Alpha',
        role_name: 'PROJECT.MEMBER',
      },
      {
        scope_type: 'customer',
        scope_uuid: 'o3',
        scope_name: 'Expired',
        role_name: 'CUSTOMER.OWNER',
        expiration_time: '2000-01-01T00:00:00Z',
      },
    ]);
    expect(creatableCustomers(owner)).toEqual([
      { id: 'o1', name: 'Demo Organization' },
      { id: 'o2', name: 'Research Lab' },
    ]);
    expect(creatableCustomers(undefined)).toEqual([]);
  });

  it('merges them with the organisations of the projects, once each', () => {
    expect(
      mergeOrganizations(
        [{ id: 'o2', name: 'Research Lab' }],
        [
          { id: 'o1', name: 'Demo Organization' },
          { id: 'o2', name: 'Research Lab' },
        ],
      ),
    ).toEqual([
      { id: 'o1', name: 'Demo Organization' },
      { id: 'o2', name: 'Research Lab' },
    ]);
  });
});
