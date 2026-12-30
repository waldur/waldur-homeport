import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import * as hasPermissionModule from '@/permissions/hasPermission';
import * as workspaceHooks from '@/workspace/hooks';

import { useCanRemoveTeamMember } from './useCanRemoveTeamMember';

const call = { uuid: 'call-uuid', customer_uuid: 'customer-uuid' };

const canRemoveAs = (user, skip?: boolean) => {
  vi.spyOn(ENV, 'roles', 'get').mockReturnValue([
    { name: 'CALL.MANAGER', permissions: [] },
    {
      name: 'CUSTOMER.OWNER',
      permissions: [PermissionEnum.DELETE_CALL_PERMISSION],
    },
  ] as any);
  vi.mocked(workspaceHooks.useUser).mockReturnValue(user);
  return renderHook(() => useCanRemoveTeamMember(call, skip)).result.current;
};

describe('useCanRemoveTeamMember', () => {
  afterEach(() => vi.restoreAllMocks());

  it('allows an owner of the call organization', () => {
    expect(
      canRemoveAs({
        permissions: [
          {
            role_name: 'CUSTOMER.OWNER',
            scope_type: 'customer',
            scope_uuid: 'customer-uuid',
          },
        ],
      }),
    ).toBe(true);
  });

  it('allows staff', () => {
    expect(canRemoveAs({ is_staff: true, permissions: [] })).toBe(true);
  });

  // Support reads the call team but holds no role that may change it.
  it('refuses support', () => {
    expect(canRemoveAs({ is_support: true, permissions: [] })).toBe(false);
  });

  it('refuses a role without the delete permission', () => {
    expect(
      canRemoveAs({
        permissions: [
          {
            role_name: 'CALL.MANAGER',
            scope_type: 'call',
            scope_uuid: 'call-uuid',
          },
        ],
      }),
    ).toBe(false);
  });

  it('checks nothing when the caller decides', () => {
    const permissionCheck = vi.spyOn(hasPermissionModule, 'hasPermission');
    canRemoveAs({ is_staff: true, permissions: [] }, true);
    expect(permissionCheck).not.toHaveBeenCalled();
  });
});
