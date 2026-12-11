import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ProposalCallMenu } from './ProposalCallMenu';

const call = {
  uuid: 'call-uuid',
  manager_uuid: 'managing-org-uuid',
  customer_uuid: 'customer-uuid',
} as any;

const signInAs = (user: object) =>
  vi.mocked(useUser).mockReturnValue(user as any);

const withRole = (role_name: string) => ({
  permissions: [
    {
      role_name,
      scope_type: 'call',
      scope_uuid: 'call-uuid',
      customer_uuid: 'customer-uuid',
    },
  ],
});

const entries = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Call' }));
  return (await screen.findAllByRole('menuitem')).map(
    (item) => item.textContent,
  );
};

describe('ProposalCallMenu', () => {
  beforeEach(() => {
    vi.spyOn(ENV, 'roles', 'get').mockReturnValue([
      { name: 'CALL.ROUND_CLOSER', permissions: [PermissionEnum.CLOSE_ROUNDS] },
      { name: 'CALL.MANAGER', permissions: [PermissionEnum.UPDATE_CALL] },
      { name: 'CALL.REVIEWER', permissions: [] },
    ] as any);
  });

  it.each([
    ['a call manager', withRole('CALL.MANAGER')],
    ['support', { is_support: true, permissions: [] }],
  ])('leads %s to every page of the call', async (_, user) => {
    signInAs(user);
    renderWithProviders(<ProposalCallMenu call={call} />);
    expect(await entries()).toEqual(['Manage', 'Validation', 'Edit']);
  });

  it('leads a round closer to the Edit page only', async () => {
    signInAs(withRole('CALL.ROUND_CLOSER'));
    renderWithProviders(<ProposalCallMenu call={call} />);
    expect(await entries()).toEqual(['Edit']);
  });

  it('is hidden from a reviewer, and until the call loads', () => {
    signInAs(withRole('CALL.REVIEWER'));
    renderWithProviders(<ProposalCallMenu call={call} />);
    signInAs(withRole('CALL.MANAGER'));
    renderWithProviders(<ProposalCallMenu />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
