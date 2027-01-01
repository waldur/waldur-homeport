import { describe, expect, it, vi } from 'vitest';
import { rolesList, usersMeRetrieve } from 'waldur-js-client';

import {
  fetchGrants,
  GrantedRole,
  Grants,
  holdsPermission,
  isGrantInScope,
} from './grants';

const role = (fields: Partial<GrantedRole>): GrantedRole => ({
  role_name: 'ROLE',
  scope_type: 'customer',
  scope_uuid: 'org-1',
  expiration_time: null,
  ...fields,
});

const grantsOf = (...permissions: GrantedRole[]): Grants => ({
  isStaff: false,
  permissions,
  roles: new Map([['ROLE', new Set(['X.DO'])]]),
});

describe('isGrantInScope', () => {
  it('matches a role by its scope type and uuid', () => {
    expect(
      isGrantInScope(role({}), [{ type: 'customer', uuid: 'org-1' }]),
    ).toBe(true);
    expect(
      isGrantInScope(role({}), [{ type: 'customer', uuid: 'org-2' }]),
    ).toBe(false);
    expect(isGrantInScope(role({}), [{ type: 'project', uuid: 'org-1' }])).toBe(
      false,
    );
  });

  it('matches a site-wide role without a uuid, and no role on an unknown scope', () => {
    expect(
      isGrantInScope(role({ scope_type: 'global', scope_uuid: null }), [
        { type: 'global' },
      ]),
    ).toBe(true);
    expect(isGrantInScope(role({}), [{ type: 'customer', uuid: null }])).toBe(
      false,
    );
  });

  it("matches a service provider role by the provider's organisation", () => {
    const provider = role({
      scope_type: 'service_provider',
      scope_uuid: 'sp-1',
      customer_uuid: 'org-1',
    });
    expect(
      isGrantInScope(provider, [{ type: 'service_provider', uuid: 'org-1' }]),
    ).toBe(true);
    expect(
      isGrantInScope(provider, [{ type: 'service_provider', uuid: 'sp-1' }]),
    ).toBe(false);
  });
});

describe('holdsPermission', () => {
  const scopes = [{ type: 'customer', uuid: 'org-1' }];

  it('needs a current role on the scope that carries the permission', () => {
    expect(holdsPermission(grantsOf(role({})), 'X.DO', scopes)).toBe(true);
    expect(holdsPermission(grantsOf(role({})), 'X.OTHER', scopes)).toBe(false);
    expect(
      holdsPermission(
        grantsOf(role({ expiration_time: '2000-01-01T00:00:00Z' })),
        'X.DO',
        scopes,
      ),
    ).toBe(false);
    expect(holdsPermission(undefined, 'X.DO', scopes)).toBe(false);
  });

  it('does not let staff through by itself', () => {
    expect(
      holdsPermission({ ...grantsOf(), isStaff: true }, 'X.DO', scopes),
    ).toBe(false);
  });
});

describe('fetchGrants', () => {
  it('reads the user and every role, inactive ones too, as the backend counts them', async () => {
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: { uuid: 'u1', is_staff: true, permissions: [role({})] },
    } as any);
    vi.mocked(rolesList).mockResolvedValue({
      data: [
        {
          name: 'ROLE',
          description: 'Lead applicant',
          is_system_role: true,
          permissions: ['X.DO'],
          is_active: true,
        },
        { name: 'OLD', permissions: ['X.DO'], is_active: false },
      ],
      response: { headers: new Headers({ 'x-result-count': '2' }) },
    } as any);
    const grants = await fetchGrants();
    expect(grants.userUuid).toBe('u1');
    expect(grants.isStaff).toBe(true);
    expect(grants.roles.has('ROLE')).toBe(true);
    expect(grants.roles.has('OLD')).toBe(true);
    expect(grants.roleNames).toEqual(new Map([['ROLE', 'Lead applicant']]));
  });
});
