import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MyNotification } from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { router } from '@/router';
import { useUser } from '@/workspace/hooks';

import { NotificationRowActions } from './NotificationRowActions';

// The menu's items inline, each a button named by its title.
vi.mock('waldur-table/src/ActionsDropdown', () => ({
  ActionsDropdown: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title, action }) => (
    <button type="button" onClick={action}>
      {title}
    </button>
  ),
}));

const renderActions = (row: Partial<MyNotification>) =>
  render(
    <NotificationRowActions
      row={
        {
          uuid: 'n1',
          scope_type: null,
          scope_uuid: '',
          redacted: true,
          ...row,
        } as MyNotification
      }
      refetch={vi.fn()}
    />,
  );

describe('NotificationRowActions', () => {
  it('opens the pending invitations for an invitation whose link was removed', async () => {
    renderActions({ notification_key: 'users.invitation_created' });
    await userEvent.click(
      screen.getByRole('button', { name: 'View your invitations' }),
    );
    expect(useModal().openDialog).toHaveBeenCalled();
  });

  it('opens the review invitations for a reviewer invitation', async () => {
    renderActions({ notification_key: 'proposal.reviewer_invitation' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Open review invitations' }),
    );
    expect(router.stateService.go).toHaveBeenCalledWith('reviews-invitations');
  });

  it('offers to change the email again, unless the address is locked', () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'u1',
      email: 'a@example.com',
    } as any);
    const { unmount } = renderActions({
      notification_key: 'structure.change_email_request',
    });
    expect(
      screen.getByRole('button', { name: 'Change email again' }),
    ).toBeInTheDocument();
    unmount();

    vi.mocked(useUser).mockReturnValue({
      uuid: 'u1',
      email: 'a@example.com',
      identity_provider_fields: ['email'],
    } as any);
    renderActions({ notification_key: 'structure.change_email_request' });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers nothing to redo for a mail that kept its link', () => {
    renderActions({
      notification_key: 'users.invitation_created',
      redacted: false,
    });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers nothing to redo for an approval mail, only its object', () => {
    renderActions({
      notification_key: 'users.invitation_approved',
      scope_type: 'structure.customer',
      scope_uuid: 'c'.repeat(32),
    });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Open organization' }),
    ).toBeInTheDocument();
  });
});
