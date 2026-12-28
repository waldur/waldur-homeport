import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userInvitationsCancel, userInvitationsSend } from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import * as workspaceHooks from '@/workspace/hooks';

import { InvitationActions } from './InvitationActions';

const invitation = {
  uuid: 'invitation-1',
  state: 'pending',
  email: 'invitee@example.com',
  scope_type: 'proposal',
  scope_uuid: 'proposal-1',
};

const openMenu = async (canManage?: boolean, confirmationNote?: string) => {
  vi.mocked(workspaceHooks.useUser).mockReturnValue({
    uuid: 'viewer',
    permissions: [],
  } as any);
  renderWithProviders(
    <InvitationActions
      invitation={invitation}
      refetch={vi.fn()}
      canManage={canManage}
      confirmationNote={confirmationNote}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  return ['Resend', 'Cancel'].map((name) =>
    screen.getByRole('menuitem', { name: new RegExp(name) }),
  );
};

describe('InvitationActions', () => {
  const confirm = () => vi.mocked(useModal().confirm);

  beforeEach(() => {
    vi.clearAllMocks();
    confirm().mockResolvedValue(undefined);
  });

  it('follows the rules of the scope when it has its own', async () => {
    for (const item of await openMenu(true)) {
      expect(item).not.toHaveAttribute('aria-disabled', 'true');
    }
  });

  it("asks for the scope's team permission otherwise", async () => {
    for (const item of await openMenu()) {
      expect(item).toHaveAttribute('aria-disabled', 'true');
    }
  });

  const ACTIONS = [
    ['resend', 0, userInvitationsSend, 'Resend'],
    ['cancel', 1, userInvitationsCancel, 'Cancel invitation'],
  ] as const;

  it.each(ACTIONS)('goes on to %s without a note', async (_, index, call) => {
    await userEvent.click((await openMenu(true))[index]);
    await waitFor(() => expect(call).toHaveBeenCalledTimes(1));
    expect(confirm()).not.toHaveBeenCalled();
  });

  it.each(ACTIONS)(
    'asks before it goes on to %s',
    async (verb, index, call, label) => {
      await userEvent.click((await openMenu(true, 'Recorded.'))[index]);
      await waitFor(() => expect(call).toHaveBeenCalledTimes(1));
      render(<>{confirm().mock.calls[0][1]}</>);
      expect(
        screen.getByText(
          `Are you sure you want to ${verb} the invitation to invitee@example.com?`,
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('Recorded.')).toBeInTheDocument();
      expect(confirm().mock.calls[0][2]).toMatchObject({
        positiveButton: label,
        negativeButton: 'Back',
      });
    },
  );

  it.each(ACTIONS)('does not %s when declined', async (_, index, call) => {
    confirm().mockRejectedValue(undefined);
    await userEvent.click((await openMenu(true, 'Recorded.'))[index]);
    await waitFor(() => expect(confirm()).toHaveBeenCalledTimes(1));
    expect(call).not.toHaveBeenCalled();
  });
});
