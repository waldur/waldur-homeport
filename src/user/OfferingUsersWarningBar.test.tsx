import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useUser } from '@/workspace/hooks';

import { usePendingOfferingUsers } from './hooks/usePendingOfferingUsers';
import { OfferingUsersWarningBar } from './OfferingUsersWarningBar';
import { getAttentionSignature } from './offeringUsersWarningBarDismissal';

vi.mock('./hooks/usePendingOfferingUsers', () => ({
  usePendingOfferingUsers: vi.fn(),
}));

const commented = {
  uuid: 'a',
  offering_name: 'HPC cluster',
  state: 'OK',
  service_provider_comment: 'Please link your account',
};

const pending = {
  uuid: 'b',
  offering_name: 'Storage',
  state: 'Pending account linking',
};

const givenAccounts = (accounts: any[]) =>
  vi.mocked(usePendingOfferingUsers).mockReturnValue({
    data: accounts,
    isLoading: false,
  } as any);

const onRoute = (name: string) =>
  vi.mocked(useCurrentStateAndParams).mockReturnValue({
    state: { name },
    params: {},
  } as any);

describe('OfferingUsersWarningBar', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(useUser).mockReturnValue({ uuid: 'user' } as any);
    onRoute('project.dashboard');
  });

  it('shows outside the profile pages', () => {
    givenAccounts([pending]);

    render(<OfferingUsersWarningBar />);

    expect(
      screen.getByText('Action required for some accounts.'),
    ).toBeInTheDocument();
  });

  it('is hidden on the remote accounts page, which already lists them', () => {
    givenAccounts([pending]);
    onRoute('profile-remote-accounts');

    const { container } = render(<OfferingUsersWarningBar />);

    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden on the resource page, which shows the message itself', () => {
    givenAccounts([commented]);
    onRoute('marketplace-resource-details');

    const { container } = render(<OfferingUsersWarningBar />);

    expect(container).toBeEmptyDOMElement();
  });

  it('uses the singular for one account without a message', () => {
    givenAccounts([pending]);

    render(<OfferingUsersWarningBar />);

    expect(
      screen.getByText(/You have 1 account that needs your attention/),
    ).toBeInTheDocument();
  });

  it('shows a single provider message in the bar', () => {
    givenAccounts([commented]);

    render(<OfferingUsersWarningBar />);

    expect(
      screen.getByText('Message from the service provider of HPC cluster:'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Please link your account/)).toBeInTheDocument();
  });

  it('counts several accounts instead of listing them', () => {
    givenAccounts([commented, pending]);

    render(<OfferingUsersWarningBar />);

    expect(
      screen.getByText(/You have 2 accounts that need your attention/),
    ).toBeInTheDocument();
  });

  it('stays dismissed until something changes', async () => {
    givenAccounts([commented]);

    const { container, rerender } = render(<OfferingUsersWarningBar />);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(container).toBeEmptyDOMElement();

    // A fresh mount reads the dismissal back from storage.
    const { container: remounted } = render(<OfferingUsersWarningBar />);
    expect(remounted).toBeEmptyDOMElement();

    givenAccounts([
      { ...commented, service_provider_comment: 'Account linked, thanks' },
    ]);
    rerender(<OfferingUsersWarningBar />);

    expect(screen.getByText(/Account linked, thanks/)).toBeInTheDocument();
  });
});

describe('getAttentionSignature', () => {
  it('does not depend on order and changes with the comment', () => {
    const first = getAttentionSignature([commented, pending] as any);

    expect(getAttentionSignature([pending, commented] as any)).toBe(first);
    expect(
      getAttentionSignature([
        { ...commented, service_provider_comment: 'Edited' },
        pending,
      ] as any),
    ).not.toBe(first);
    expect(first).not.toContain('Please link your account');
  });
});
