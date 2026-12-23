import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usersMeCookieConsentUpdate } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { ImpersonationStorage } from '@/core/StorageManager';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';
import { useImpersonatorUser, useSetUser, useUser } from '@/workspace/hooks';

import { CookieSettingsDialog } from './CookieSettingsDialog';
import { getConsent, getVisitChoice, setConsent } from './CookiesStorage';

const setUser = vi.hoisted(() => vi.fn());

const put = vi.mocked(usersMeCookieConsentUpdate);

const close = vi.fn();

const decided = (analytics: boolean | null) => ({
  uuid: 'user-1',
  cookie_consent: { analytics, version: '', modified: null },
});

describe('CookieSettingsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    ENV.plugins.WALDUR_CORE.MATOMO_URL_BASE = 'https://matomo.example/';
    ENV.plugins.WALDUR_CORE.MATOMO_SITE_ID = 1;
    ImpersonationStorage.remove();
    vi.mocked(useUser).mockReturnValue(decided(null) as never);
    vi.mocked(useSetUser).mockReturnValue(setUser);
    vi.mocked(useImpersonatorUser).mockReturnValue(null);
    put.mockImplementation((options) =>
      Promise.resolve({
        data: {
          analytics: options.body.analytics,
          version: '',
          modified: '2026-06-01T00:00:00Z',
        },
      } as never),
    );
  });

  it('renders strictly necessary and analytics', () => {
    renderWithProviders(<CookieSettingsDialog close={close} />);

    expect(screen.getByText('Cookie settings')).toBeInTheDocument();
    expect(screen.getByText('Strictly necessary')).toBeInTheDocument();
    expect(screen.getByText('Analytics cookies')).toBeInTheDocument();
    expect(screen.queryByText('Marketing cookies')).not.toBeInTheDocument();
    expect(screen.queryByText('Functional cookies')).not.toBeInTheDocument();
    expect(screen.getByText('View Privacy Policy')).toBeInTheDocument();
  });

  it('keeps strictly necessary cookies on and locked', () => {
    renderWithProviders(<CookieSettingsDialog close={close} />);

    const necessary = screen.getByRole('checkbox', {
      name: 'Strictly necessary',
    });
    expect(necessary).toBeChecked();
    expect(necessary).toBeDisabled();
  });

  it('saves an acceptance on the account and in this browser', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    await user.click(
      screen.getByRole('checkbox', { name: 'Analytics cookies' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { analytics: true },
      }),
    );
    expect(getConsent()).toBe('true');
    expect(getVisitChoice()).toBe('true');
    expect(setUser).toHaveBeenCalledWith(
      expect.objectContaining({
        cookie_consent: expect.objectContaining({ analytics: true }),
      }),
    );
    expect(useNotify().showSuccess).toHaveBeenCalledWith(
      'Cookie settings saved.',
    );
  });

  it('withdraws analytics and clears the stored acceptance', async () => {
    setConsent('true');
    vi.mocked(useUser).mockReturnValue(decided(true) as never);
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    await user.click(
      screen.getByRole('checkbox', { name: 'Analytics cookies' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(put).toHaveBeenCalledWith(
      expect.objectContaining({ body: { analytics: false } }),
    );
    expect(getConsent()).toBe('essential');
  });

  it('keeps a logged-out choice in this browser only', async () => {
    vi.mocked(useUser).mockReturnValue(null);
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    await user.click(
      screen.getByRole('checkbox', { name: 'Analytics cookies' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(put).not.toHaveBeenCalled();
    expect(getConsent()).toBe('true');
    expect(getVisitChoice()).toBe('true');
  });

  it('does not call an API that has no cookie consent yet', async () => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-1' } as never);
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(put).not.toHaveBeenCalled();
    expect(getConsent()).toBe('essential');
    expect(getVisitChoice()).toBe('essential');
  });

  it('stays open when saving the account fails', async () => {
    put.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    await user.click(
      screen.getByRole('checkbox', { name: 'Analytics cookies' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(useNotify().showErrorResponse).toHaveBeenCalled(),
    );
    expect(close).not.toHaveBeenCalled();
    expect(getConsent()).toBeNull();
    expect(getVisitChoice()).toBeNull();
  });

  it('refuses a change while impersonating', () => {
    vi.mocked(useImpersonatorUser).mockReturnValue({ uuid: 'staff' } as never);
    renderWithProviders(<CookieSettingsDialog close={close} />);

    expect(
      screen.getByRole('checkbox', { name: 'Analytics cookies' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(
      screen.getAllByText('Only you can change this, through your own sign-in.')
        .length,
    ).toBeGreaterThan(0);
  });

  it('hides analytics and does not save a decision when Matomo is not configured', async () => {
    ENV.plugins.WALDUR_CORE.MATOMO_URL_BASE = '';
    ENV.plugins.WALDUR_CORE.MATOMO_SITE_ID = 0;
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    expect(
      screen.queryByRole('checkbox', { name: 'Analytics cookies' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(close).toHaveBeenCalledTimes(1);
    expect(put).not.toHaveBeenCalled();
    expect(getConsent()).toBeNull();
    expect(useNotify().showSuccess).not.toHaveBeenCalled();
  });

  it('closes dialog on cancel', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CookieSettingsDialog close={close} />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(close).toHaveBeenCalledTimes(1);
    expect(put).not.toHaveBeenCalled();
  });
});
