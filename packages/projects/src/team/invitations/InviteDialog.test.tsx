import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  notificationMessagesTemplatesList,
  userInvitationsCheckDuplicates,
  userInvitationsCreate,
} from 'waldur-js-client';

import { InviteDialog, InviteDialogProps } from './InviteDialog';

const memberRole = {
  uuid: 'member-uuid',
  name: 'PROPOSAL.MEMBER',
  description: 'Proposal member',
  content_type: 'proposal',
  is_active: true,
};

const renderDialog = (props: Partial<InviteDialogProps> = {}) =>
  renderWithProviders(
    <InviteDialog
      scope={{ url: '/proposals/1/' }}
      roles={[memberRole]}
      {...props}
    />,
  );

const fillRow = async () => {
  await userEvent.type(
    screen.getByPlaceholderText('Enter email address'),
    'invitee@example.com',
  );
  await userEvent.click(screen.getByRole('combobox', { name: /^Role/ }));
  await userEvent.click(
    await screen.findByRole('option', { name: 'Proposal member' }),
  );
};

const button = (name: string) => screen.getByRole('button', { name });

const answerCheck = (existing_roles = []) =>
  vi.mocked(userInvitationsCheckDuplicates).mockResolvedValue({
    data: { duplicates: [], existing_roles },
  } as any);

const adminHeld = {
  email: 'invitee@example.com',
  role: 'member-uuid',
  existing_role: 'admin-uuid',
  existing_role_name: 'PROPOSAL.ADMIN',
  existing_role_description: 'Proposal administrator',
  is_same_role: false,
};

describe('InviteDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notificationMessagesTemplatesList).mockResolvedValue({
      data: [],
    } as any);
    answerCheck();
  });

  it('checks the rows, asks for a message and sends the invitation', async () => {
    renderDialog();
    await fillRow();
    await userEvent.click(button('Continue'));
    await userEvent.type(
      await screen.findByPlaceholderText('Enter custom message...'),
      'Join us',
    );
    await userEvent.click(button('Send invitation'));
    await waitFor(() =>
      expect(userInvitationsCreate).toHaveBeenCalledWith({
        body: {
          role: 'member-uuid',
          email: 'invitee@example.com',
          extra_invitation_text: 'Join us',
          scope: '/proposals/1/',
        },
      }),
    );
  });

  it.each([
    ['sends the civil number', ' EE123 ', { civil_number: 'EE123' }],
    ['leaves out a blank civil number', '  ', {}],
  ])('%s', async (_, typed, sent) => {
    renderDialog({ civilNumber: {} });
    await fillRow();
    await userEvent.type(
      screen.getByPlaceholderText('e.g. EE123456789'),
      typed,
    );
    await userEvent.click(button('Continue'));
    await screen.findByPlaceholderText('Enter custom message...');
    await userEvent.click(button('Send invitation'));
    await waitFor(() => expect(userInvitationsCreate).toHaveBeenCalledTimes(1));
    const { body } = vi.mocked(userInvitationsCreate).mock.calls[0][0];
    expect(body).toEqual({
      role: 'member-uuid',
      email: 'invitee@example.com',
      scope: '/proposals/1/',
      ...sent,
    });
  });

  it('takes no spaces for a required civil number', async () => {
    renderDialog({ civilNumber: { required: true } });
    await fillRow();
    const number = screen.getByPlaceholderText('e.g. EE123456789');
    await userEvent.type(number, '  ');
    expect(button('Continue')).toBeDisabled();
    await userEvent.type(number, 'EE123');
    expect(button('Continue')).toBeEnabled();
  });

  it('warns once about another role, then lets the inviter go on', async () => {
    answerCheck([adminHeld]);
    renderDialog();
    await fillRow();
    await userEvent.click(button('Continue'));
    expect(
      await screen.findByText('One row has a warning.'),
    ).toBeInTheDocument();
    await userEvent.click(button('Continue'));
    expect(
      await screen.findByPlaceholderText('Enter custom message...'),
    ).toBeInTheDocument();
  });

  it('stops there where a person may have only one role', async () => {
    answerCheck([adminHeld]);
    renderDialog({ onlyOneRole: true });
    await fillRow();
    await userEvent.click(button('Continue'));
    expect(
      await screen.findByText(
        'One row needs attention before you can continue.',
      ),
    ).toBeInTheDocument();
    expect(button('Continue')).toBeDisabled();
  });

  it("holds the rows for the frontend's own rule", async () => {
    renderDialog({
      useBlockedReason: (rows) =>
        rows.some((row) => row?.role_project) ? 'Not this one' : undefined,
    });
    await fillRow();
    expect(button('Continue')).toBeDisabled();
  });

  it('asks for a civil number only when told to', () => {
    const { unmount } = renderDialog();
    expect(screen.queryByText('Civil number')).not.toBeInTheDocument();
    unmount();
    renderDialog({ civilNumber: {} });
    expect(screen.getByText('Civil number')).toBeInTheDocument();
  });
});
