import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModal } from 'waldur-ui';

import { AddProposalMemberMenu } from './AddProposalMemberMenu';

const openInviteDialog = vi.fn();
const refetchInvitations = vi.fn();
const roles = ['PROPOSAL.ADMIN', 'PROPOSAL.MEMBER'];

const openMenu = async (props = {}) => {
  renderWithProviders(
    <AddProposalMemberMenu
      proposal={{ uuid: 'proposal-1' }}
      roles={roles}
      canInvite
      openInviteDialog={openInviteDialog}
      deploymentRoles={[]}
      refetchUsers={vi.fn()}
      refetchInvitations={refetchInvitations}
      {...props}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
};

const choose = (name: string) =>
  userEvent.click(screen.getByRole('menuitem', { name }));

/** What the dialog for adding a member was opened with. */
const memberDialog = () =>
  vi.mocked(useModal().openDialog).mock.calls[0]?.[1] as any;

const invited = { roles, refetch: refetchInvitations };

describe('AddProposalMemberMenu', () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens the frontend's invite dialog with the roles offered", async () => {
    await openMenu();
    await choose('Invite by mail');
    expect(openInviteDialog).toHaveBeenCalledWith(invited);
  });

  it('adds a member, or invites one who is not found', async () => {
    await openMenu();
    await choose('Member');
    expect(memberDialog()).toMatchObject({
      scope: { uuid: 'proposal-1' },
      roleTypes: ['proposal'],
      roles,
    });
    memberDialog().onInviteByMail();
    expect(openInviteDialog).toHaveBeenCalledWith(invited);
  });

  it('leaves inviting out for who may only add', async () => {
    await openMenu({ canInvite: false });
    expect(
      screen.queryByRole('menuitem', { name: 'Invite by mail' }),
    ).not.toBeInTheDocument();
    await choose('Member');
    expect(memberDialog()).toMatchObject({ onInviteByMail: undefined });
  });

  it.each(['Member', 'Invite by mail'])(
    'opens nothing for %s unless confirmed',
    async (item) => {
      const beforeOpen = vi.fn().mockResolvedValue(false);
      await openMenu({ beforeOpen });
      await choose(item);
      expect(beforeOpen).toHaveBeenCalledTimes(1);
      expect(openInviteDialog).not.toHaveBeenCalled();
      expect(memberDialog()).toBeUndefined();
    },
  );
});
