import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { userInvitationsDelete } from 'waldur-js-client';

import { InvitationMenu } from './InvitationMenu';

const openMenu = async (props) => {
  const refetch = vi.fn();
  renderWithProviders(
    <InvitationMenu
      invitation={{
        uuid: 'invitation-1',
        email: 'invitee@example.com',
        state: 'accepted',
      }}
      refetch={refetch}
      canManage
      {...props}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  return refetch;
};

describe('InvitationMenu', () => {
  it('leaves an accepted invitation as it is', async () => {
    await openMenu({});
    for (const name of [/Resend/, /Cancel/]) {
      expect(screen.getByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();
  });

  it('deletes it where that is offered', async () => {
    const refetch = await openMenu({ canDelete: true });
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(userInvitationsDelete).toHaveBeenCalledWith({
      path: { uuid: 'invitation-1' },
    });
  });
});
