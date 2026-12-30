import { createTestWrapper } from '@/test/harness';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userInvitationsCheckDuplicates } from 'waldur-js-client';

import { useSendInvitations } from './useSendInvitations';

const memberRole = {
  uuid: 'member-uuid',
  name: 'PROJECT.MEMBER',
  description: 'Project member',
  content_type: 'project',
  is_active: true,
} as any;

const project = { uuid: 'project-uuid', url: '/projects/project-uuid/' };

describe('useSendInvitations checkDuplicates', () => {
  const context = {
    customer: { uuid: 'customer-uuid', url: '/customers/customer-uuid/' },
  } as any;

  const formData = {
    rows: [
      {
        email: 'member@example.com',
        role_project: { role: memberRole, project },
      },
    ],
  } as any;

  const renderCheck = () => {
    const { wrapper } = createTestWrapper();
    return renderHook(() => useSendInvitations(context).checkDuplicates, {
      wrapper,
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns pending duplicates and existing roles side by side', async () => {
    vi.mocked(userInvitationsCheckDuplicates).mockResolvedValue({
      data: {
        duplicates: [{ email: 'member@example.com', role: 'member-uuid' }],
        existing_roles: [
          {
            email: 'member@example.com',
            role: 'member-uuid',
            existing_role: 'admin-uuid',
            existing_role_name: 'PROJECT.ADMIN',
            existing_role_description: 'Project administrator',
            is_same_role: false,
          },
        ],
      },
    } as any);

    const { result } = renderCheck();
    const outcome = await result.current(formData);

    // Both carry the project they were checked in, so a verdict can be
    // dropped from a row that moves to another project.
    expect(outcome.duplicatePairs).toEqual([
      {
        email: 'member@example.com',
        roleUuid: 'member-uuid',
        projectUuid: 'project-uuid',
      },
    ]);
    expect(outcome.existingRoleHits).toEqual([
      {
        email: 'member@example.com',
        roleUuid: 'member-uuid',
        projectUuid: 'project-uuid',
        existingRoleUuid: 'admin-uuid',
        existingRoleName: 'Project administrator',
        isSameRole: false,
      },
    ]);
  });

  it('returns both lists empty when no row is complete', async () => {
    const { result } = renderCheck();
    const outcome = await result.current({ rows: [{ email: '' }] } as any);

    expect(outcome).toEqual({ duplicatePairs: [], existingRoleHits: [] });
    expect(userInvitationsCheckDuplicates).not.toHaveBeenCalled();
  });
});
