import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsAddUser, usersList } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import { AddUserDialog } from './AddUserDialog';

/** The user search finds the expert, and nobody else. */
const mockUserSearch = () =>
  vi.mocked(usersList).mockImplementation((({ query }) => {
    const data = query.query?.startsWith('expert')
      ? [{ uuid: 'expert-uuid', full_name: 'Expert Example' }]
      : [];
    return Promise.resolve({
      data,
      response: new Response(null, {
        headers: { 'x-result-count': String(data.length) },
      }),
    });
  }) as any);

/** Picks the expert, gives a reason and submits. */
const addExpertWithReason = async (user, reason: string) => {
  await user.type(screen.getAllByRole('combobox')[0], 'expert');
  await user.click(await screen.findByText('Expert Example'));
  await user.type(screen.getByLabelText(/Reason/), reason);
  await user.click(screen.getByRole('button', { name: 'Add role' }));
};

const call = {
  url: '/api/proposal-protected-calls/call-uuid/',
  uuid: 'call-uuid',
  customer_uuid: 'customer-uuid',
};

const searchForUnknownUser = async (user) => {
  // The user picker comes first, before the role and expiry fields.
  const input = screen.getAllByRole('combobox')[0];
  await user.type(input, 'newcomer');
};

vi.mock('waldur-proposals/src/team/ProposalExpiryHint', () => ({
  ProposalExpiryHint: () => <span data-testid="expiry-hint" />,
}));

describe('AddUserDialog', () => {
  const features = ENV.FEATURES;
  beforeEach(() => {
    mockUserSearch();
  });
  afterEach(() => {
    ENV.FEATURES = features;
  });

  it('explains the expiry against the project length only for a proposal', () => {
    renderWithProviders(
      <AddUserDialog scope={call} roleTypes={['call']} refetch={vi.fn()} />,
    );
    expect(screen.queryByTestId('expiry-hint')).not.toBeInTheDocument();

    renderWithProviders(
      <AddUserDialog
        scope={
          {
            url: '/api/proposal-proposals/p1/',
            uuid: 'p1',
            call_uuid: 'call-uuid',
          } as any
        }
        roleTypes={['proposal']}
        refetch={vi.fn()}
      />,
    );
    expect(screen.getByTestId('expiry-hint')).toBeInTheDocument();
  });

  it('names the round a role is granted on', () => {
    renderWithProviders(
      <AddUserDialog
        scope={call}
        scopeLabel="Round 01.01.2027-01.03.2027"
        roleTypes={['round']}
        refetch={vi.fn()}
      />,
    );
    expect(
      screen.getByText(
        'Select a user and assign a role in Round 01.01.2027-01.03.2027.',
      ),
    ).toBeInTheDocument();
  });

  it('offers an invitation when no user matches the search', async () => {
    const user = userEvent.setup();
    const onInviteByMail = vi.fn();
    renderWithProviders(
      <AddUserDialog
        scope={call}
        roleTypes={['call']}
        refetch={vi.fn()}
        onInviteByMail={onInviteByMail}
      />,
    );
    await searchForUnknownUser(user);
    const link = await screen.findByRole('button', {
      name: 'Invite them by email',
    });
    await user.click(link);
    expect(onInviteByMail).toHaveBeenCalled();
  });

  it('only says nothing was found when the user may not invite', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <AddUserDialog scope={call} roleTypes={['call']} refetch={vi.fn()} />,
    );
    await searchForUnknownUser(user);
    await waitFor(() =>
      expect(screen.getByText('No users found.')).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('button', { name: 'Invite them by email' }),
    ).toBeNull();
  });

  it('has no reason field while the feature is off', () => {
    ENV.FEATURES = {} as any;
    renderWithProviders(
      <AddUserDialog
        scope={call}
        roleTypes={['call']}
        roles={['CALL.REVIEWER']}
        refetch={vi.fn()}
      />,
    );
    expect(screen.queryByLabelText(/Reason/)).not.toBeInTheDocument();
  });

  it('records why the role is granted', async () => {
    ENV.FEATURES = { marketplace: { show_call_grant_reason: true } } as any;
    const user = userEvent.setup();
    vi.mocked(proposalProtectedCallsAddUser).mockResolvedValueOnce({} as any);
    renderWithProviders(
      <AddUserDialog
        scope={call}
        roleTypes={['call']}
        roles={['CALL.REVIEWER']}
        refetch={vi.fn()}
      />,
    );
    await addExpertWithReason(user, '  Contract EHPC-2026-123  ');
    await waitFor(() =>
      expect(proposalProtectedCallsAddUser).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: expect.objectContaining({
          user: 'expert-uuid',
          role: 'CALL.REVIEWER',
          reason: 'Contract EHPC-2026-123',
        }),
      }),
    );
  });
});
