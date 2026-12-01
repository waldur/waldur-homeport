import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateTime, Settings } from 'luxon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MatrixEmailSettings,
  matrixEmailSettingsPartialUpdate,
  matrixEmailSettingsRetrieve,
} from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { queryClient } from '@/core/queryClient';
import { router } from '@/router';
import { renderHookWithProviders, renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ChatEmailLevelSetting, ChatPauseSetting } from './ChatEmailSettings';
import { getPausePresets, useChatEmailSettings } from './useChatEmailSettings';

const h = vi.hoisted(() => ({ chatEnabled: true }));

vi.mock('@/matrix/utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isMatrixChatEnabled: () => h.chatEnabled,
}));

const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * HOUR;
// The server takes up to 7 days and 10 minutes; the presets stay a minute
// under 7 days, so a browser clock up to 11 minutes fast still gets through.
const LATEST_PAUSE = WEEK - 60 * 1000;

const SETTINGS: MatrixEmailSettings = {
  email_level: 'off',
  pause_until: null,
  mail_available: true,
};

const serve = (overrides: Partial<MatrixEmailSettings> = {}) => {
  const settings = { ...SETTINGS, ...overrides };
  vi.mocked(matrixEmailSettingsRetrieve).mockResolvedValue({
    data: settings,
  } as any);
  vi.mocked(matrixEmailSettingsPartialUpdate).mockImplementation(
    (options) =>
      Promise.resolve({ data: { ...settings, ...options?.body } }) as any,
  );
};

const patchBodies = () =>
  vi
    .mocked(matrixEmailSettingsPartialUpdate)
    .mock.calls.map(([options]) => options?.body);

const EmailSettings = () => (
  <>
    <ChatEmailLevelSetting />
    <ChatPauseSetting />
  </>
);

const renderTab = () => renderWithProviders(<EmailSettings />);

describe('ChatEmailSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.chatEnabled = true;
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-uuid' } as any);
  });

  afterEach(() => {
    Settings.now = () => Date.now();
    Settings.defaultZone = 'system';
    queryClient.clear();
    focusManager.setFocused(undefined);
  });

  it('defaults to Off', async () => {
    serve();
    renderTab();
    expect(await screen.findByRole('radio', { name: 'Off' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Mentions' })).not.toBeChecked();
    expect(
      screen.getByRole('radio', { name: 'Mentions and a daily summary' }),
    ).not.toBeChecked();
  });

  it('changing level patches it', async () => {
    const user = userEvent.setup();
    serve();
    renderTab();
    await user.click(await screen.findByRole('radio', { name: 'Mentions' }));

    await waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Mentions' })).toBeChecked(),
    );
    expect(patchBodies()).toEqual([{ email_level: 'mentions' }]);
  });

  // A second click before the first answer would send a second PATCH, and two
  // answers landing out of order leave the older one on screen.
  it('locks every control while a save is pending', async () => {
    const user = userEvent.setup();
    serve();
    let answer: (value: unknown) => void;
    vi.mocked(matrixEmailSettingsPartialUpdate).mockImplementation(
      (options) =>
        new Promise((resolve) => {
          answer = () => resolve({ data: { ...SETTINGS, ...options?.body } });
        }) as any,
    );
    renderTab();

    await user.click(await screen.findByRole('radio', { name: 'Mentions' }));

    await waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Off' })).toBeDisabled(),
    );
    for (const name of ['Mentions', 'Mentions and a daily summary']) {
      expect(screen.getByRole('radio', { name })).toBeDisabled();
    }
    for (const name of ['1 hour', 'Until tomorrow morning', '1 week']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }

    act(() => answer(undefined));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '1 hour' })).toBeEnabled(),
    );
    expect(screen.getByRole('radio', { name: 'Mentions' })).toBeChecked();
    expect(patchBodies()).toEqual([{ email_level: 'mentions' }]);
  });

  // Two days before the clocks go back in Tallinn: seven calendar days from
  // here are 169 hours, past what the server accepts.
  it('pause presets never exceed 7 days', async () => {
    const user = userEvent.setup();
    Settings.defaultZone = 'Europe/Tallinn';
    const now = DateTime.fromISO('2026-10-23T12:00:00').toMillis();
    Settings.now = () => now;
    serve();
    // Answered unpaused, so every preset stays on screen.
    vi.mocked(matrixEmailSettingsPartialUpdate).mockResolvedValue({
      data: SETTINGS,
    } as any);
    renderTab();

    const presets = ['1 hour', 'Until tomorrow morning', '1 week'];
    for (const [index, name] of presets.entries()) {
      await user.click(await screen.findByRole('button', { name }));
      // The buttons stay disabled until the answer lands.
      await waitFor(() => expect(patchBodies()).toHaveLength(index + 1));
      await waitFor(() =>
        expect(screen.getByRole('button', { name })).toBeEnabled(),
      );
    }

    const ends = patchBodies().map((body) => Date.parse(body.pause_until));
    for (const end of ends) {
      expect(end).toBeGreaterThan(now);
      expect(end - now).toBeLessThanOrEqual(LATEST_PAUSE);
    }
    const [hour, morning, week] = ends;
    expect(hour - now).toBe(HOUR);
    expect(DateTime.fromMillis(morning).toISO()).toBe(
      '2026-10-24T08:00:00.000+03:00',
    );
    expect(week - now).toBe(LATEST_PAUSE);
  });

  it('resume clears pause', async () => {
    const user = userEvent.setup();
    const pauseUntil = new Date(Date.now() + 2 * HOUR).toISOString();
    serve({ pause_until: pauseUntil });
    renderTab();

    // In the browser's own time zone.
    expect(
      await screen.findByText(formatDateTime(pauseUntil), { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '1 hour' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(
      await screen.findByRole('button', { name: '1 hour' }),
    ).toBeInTheDocument();
    expect(patchBodies()).toEqual([{ pause_until: null }]);
  });

  // Pause also holds the toasts and desktop notifications, which work
  // without chat email, so only the levels are locked.
  it('mail unavailable disables controls', async () => {
    serve({ mail_available: false });
    const { unmount } = renderTab();

    expect(
      await screen.findByText(/hasn't switched chat email on/),
    ).toBeInTheDocument();
    for (const name of ['Off', 'Mentions', 'Mentions and a daily summary']) {
      expect(screen.getByRole('radio', { name })).toBeDisabled();
    }
    for (const name of ['1 hour', 'Until tomorrow morning', '1 week']) {
      expect(screen.getByRole('button', { name })).toBeEnabled();
    }
    unmount();

    serve({
      mail_available: false,
      pause_until: new Date(Date.now() + 2 * HOUR).toISOString(),
    });
    renderTab();
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeEnabled();
  });

  // The label promises tomorrow, also early in the morning.
  it.each([
    ['07:30', '2026-11-10T07:30:00', '2026-11-11T08:00:00.000+02:00'],
    ['22:00', '2026-11-10T22:00:00', '2026-11-11T08:00:00.000+02:00'],
  ])('until tomorrow morning at %s is 08:00 the next day', (_, now, end) => {
    const morning = getPausePresets(
      DateTime.fromISO(now, { zone: 'Europe/Tallinn' }),
    ).find((preset) => preset.key === 'morning');
    expect(morning.until.toISO()).toBe(end);
  });

  // The tab refetches whenever it is looked at again; one failure must not
  // replace settings already on screen.
  it('a failed refetch keeps the loaded settings', async () => {
    serve({ email_level: 'mentions' });
    const view = renderTab();
    expect(
      await screen.findByRole('radio', { name: 'Mentions' }),
    ).toBeChecked();
    vi.mocked(matrixEmailSettingsRetrieve).mockRejectedValue({
      response: { status: 403 },
    });

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() =>
      expect(view.queryClient.getQueryCache().getAll()[0].state.status).toBe(
        'error',
      ),
    );
    expect(screen.getByRole('radio', { name: 'Mentions' })).toBeChecked();
    expect(screen.queryByText('Unable to load data.')).not.toBeInTheDocument();
  });

  it('a missing chat account shows no settings and no missing page', async () => {
    vi.mocked(matrixEmailSettingsRetrieve).mockRejectedValue({
      response: { status: 404 },
    });
    // The app's client: its error handler is what sends a 404 to the
    // not-found page.
    renderWithProviders(<EmailSettings />, { queryClient });

    await waitFor(() => expect(matrixEmailSettingsRetrieve).toHaveBeenCalled());
    await waitFor(() =>
      expect(queryClient.getQueryCache().getAll()[0].state.status).not.toBe(
        'pending',
      ),
    );
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    // A 404 is an answer here, not a page that isn't found.
    expect(router.stateService.go).not.toHaveBeenCalled();
  });

  // The toasts read the pause through the same hook on every page.
  it('makes no request while chat is off', () => {
    h.chatEnabled = false;
    const { result } = renderHookWithProviders(() => useChatEmailSettings());
    expect(result.current.data).toBeUndefined();
    expect(matrixEmailSettingsRetrieve).not.toHaveBeenCalled();
  });

  // The toasts mount signed out too: an anonymous request's 401 would read
  // as an expired session and log out a user who is just signing in.
  it('makes no request without a signed-in user', () => {
    vi.mocked(useUser).mockReturnValue({} as any);
    const { result } = renderHookWithProviders(() => useChatEmailSettings());
    expect(result.current.data).toBeUndefined();
    expect(matrixEmailSettingsRetrieve).not.toHaveBeenCalled();
  });
});
