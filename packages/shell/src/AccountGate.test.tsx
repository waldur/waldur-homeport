import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  externalLinksList,
  usersMeRetrieve,
  usersPartialUpdate,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import { AppShell } from './AppShell';

const me = (overrides = {}) =>
  ({
    data: {
      uuid: 'u1',
      permissions: [],
      agreement_date: null,
      micro_apps: { demo: true },
      ...overrides,
    },
  }) as any;

const ACCEPTED = { agreement_date: '2026-01-01T00:00:00Z' };
const INCOMPLETE = {
  profile_completeness: { missing_fields: ['first_name', 'last_name'] },
};

const Page = vi.fn(() => <span>Page</span>);

const renderShell = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppShell appName="demo" sidebarContent={<span>Navigation</span>}>
        <Page />
      </AppShell>
    </QueryClientProvider>,
  );

const accept = async () => {
  await userEvent.click(await screen.findByRole('checkbox'));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
};

describe('AccountGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(externalLinksList).mockResolvedValue({ data: [] } as any);
    vi.mocked(usersPartialUpdate).mockResolvedValue({ data: {} } as any);
  });

  it('asks for the terms in place of the pages and the navigation', async () => {
    vi.mocked(usersMeRetrieve).mockResolvedValue(me());
    renderShell();
    expect(
      await screen.findByRole('heading', { name: 'Terms of service' }),
    ).toBeInTheDocument();
    expect(Page).not.toHaveBeenCalled();
    expect(screen.queryByText('Navigation')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Terms of Service' }),
    ).toHaveAttribute('href', '/tos/');
    expect(
      screen.getByRole('link', { name: 'Privacy Policy' }),
    ).toHaveAttribute('href', '/privacy/');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('opens the page once the terms are accepted', async () => {
    vi.mocked(usersMeRetrieve)
      .mockResolvedValueOnce(me())
      .mockResolvedValue(me(ACCEPTED));
    renderShell();
    await accept();
    expect(await screen.findByText('Page')).toBeInTheDocument();
    expect(screen.getByText('Navigation')).toBeInTheDocument();
    expect(usersPartialUpdate).toHaveBeenCalledExactlyOnceWith({
      path: { uuid: 'u1' },
      body: { agree_with_policy: true },
    });
  });

  it('stays on the terms when they could not be saved', async () => {
    vi.mocked(usersMeRetrieve).mockResolvedValue(me());
    vi.mocked(usersPartialUpdate).mockRejectedValue(new Error('offline'));
    renderShell();
    await accept();
    await waitFor(() =>
      expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
        expect.anything(),
        'Unable to accept the terms of service.',
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled(),
    );
    expect(Page).not.toHaveBeenCalled();
  });

  it('asks for the profile after the terms', async () => {
    vi.mocked(usersMeRetrieve)
      .mockResolvedValueOnce(me(INCOMPLETE))
      .mockResolvedValue(me({ ...ACCEPTED, ...INCOMPLETE }));
    renderShell();
    await accept();
    expect(
      await screen.findByRole('heading', {
        name: 'Complete your profile to continue',
      }),
    ).toBeInTheDocument();
    expect(Page).not.toHaveBeenCalled();
  });

  describe('with an incomplete profile', () => {
    const incomplete = (missing_fields: string[], overrides = {}) =>
      me({
        ...ACCEPTED,
        profile_completeness: { missing_fields },
        ...overrides,
      });
    const save = () =>
      userEvent.click(screen.getByRole('button', { name: 'Save' }));

    it('opens the page once the missing fields are filled in', async () => {
      vi.mocked(usersMeRetrieve)
        .mockResolvedValueOnce(incomplete(['first_name', 'last_name']))
        .mockResolvedValue(me(ACCEPTED));
      renderShell();
      await userEvent.type(await screen.findByLabelText(/First name/), 'Ada');
      await userEvent.type(screen.getByLabelText(/Last name/), 'Lovelace');
      expect(screen.getAllByRole('textbox')).toHaveLength(2);
      await save();
      expect(await screen.findByText('Page')).toBeInTheDocument();
      expect(usersPartialUpdate).toHaveBeenCalledExactlyOnceWith({
        path: { uuid: 'u1' },
        body: { first_name: 'Ada', last_name: 'Lovelace' },
      });
    });

    it('does not take spaces for an answer', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue(incomplete(['first_name']));
      renderShell();
      await userEvent.type(await screen.findByLabelText(/First name/), '  ');
      await save();
      expect(
        await screen.findByText('This field is required.'),
      ).toBeInTheDocument();
      expect(usersPartialUpdate).not.toHaveBeenCalled();
    });

    it('keeps the answers and says why when they are refused', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue(incomplete(['first_name']));
      vi.mocked(usersPartialUpdate).mockRejectedValue({
        status: 400,
        first_name: ['Too long.'],
      });
      renderShell();
      await userEvent.type(await screen.findByLabelText(/First name/), 'Ada');
      await save();
      expect(await screen.findByText('Too long.')).toBeInTheDocument();
      expect(screen.getByLabelText(/First name/)).toHaveValue('Ada');
      expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
        expect.anything(),
        'Unable to save your profile.',
      );
      expect(Page).not.toHaveBeenCalled();
    });

    it('has no input for what the identity provider sends', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue(
        incomplete(['first_name'], {
          identity_provider_fields: ['first_name'],
          identity_provider_label: 'MyAccessID',
        }),
      );
      renderShell();
      expect(
        await screen.findByText(
          /Your identity provider, MyAccessID, did not send: First name\./,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    });

    it('sends the user to the portal and back for the email', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue(incomplete(['email']));
      renderShell();
      expect(
        await screen.findByRole('link', { name: 'Go to profile' }),
      ).toHaveAttribute(
        'href',
        `/login/?next=${encodeURIComponent(window.location.href)}`,
      );
      expect(screen.queryByRole('textbox')).toBeNull();
    });
  });
});
