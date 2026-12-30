import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import {
  getPushWhenClosed,
  getShowMessageText,
  isPermissionNoticeDismissed,
  resetDesktopNotificationPreferences,
  setPushWhenClosed,
  setShowMessageText,
} from './desktopNotificationPreferences';
import {
  closeDesktopNotifications,
  registerNotificationWorker,
  resetDesktopNotificationSupport,
} from './desktopNotifications';
import { DesktopNotificationSettings } from './DesktopNotificationSettings';
import { syncPushSubscription, usePushSyncOutcome } from './pushSubscription';

vi.mock('./desktopNotifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./desktopNotifications')>()),
  registerNotificationWorker: vi.fn(() => Promise.resolve(null)),
  closeDesktopNotifications: vi.fn(() => Promise.resolve()),
}));

vi.mock('./pushSubscription', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./pushSubscription')>()),
  syncPushSubscription: vi.fn(() => Promise.resolve()),
  usePushSyncOutcome: vi.fn(() => null),
}));

const TEXT_OPTION = 'Show message text in desktop notifications';
// A white-label deployment's name, not Waldur's.
const SITE_NAME = 'Example Portal';
const PUSH_OPTION = `Also when ${SITE_NAME} is closed`;
const ORIGINAL_SITE_NAME = ENV.plugins.WALDUR_CORE.SITE_NAME;
const PUSH_FAILED =
  "This didn't work in this browser. Reload the page to try again.";

const installBrowser = (
  permission: NotificationPermission,
  answer: NotificationPermission = 'granted',
) => {
  const notification = {
    permission,
    requestPermission: vi.fn(() => {
      notification.permission = answer;
      return Promise.resolve(answer);
    }),
  };
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal(
    'ServiceWorkerRegistration',
    class {
      showNotification() {
        return Promise.resolve();
      }
    },
  );
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: new EventTarget(),
  });
  return notification;
};

describe('DesktopNotificationSettings', () => {
  beforeEach(() => {
    vi.mocked(registerNotificationWorker).mockClear();
    vi.mocked(closeDesktopNotifications).mockClear();
    vi.mocked(syncPushSubscription).mockClear();
    vi.mocked(usePushSyncOutcome).mockReturnValue(null);
  });

  afterEach(() => {
    delete ENV.plugins.WALDUR_CORE.PUSH_NOTIFICATIONS_ENABLED;
    ENV.plugins.WALDUR_CORE.SITE_NAME = ORIGINAL_SITE_NAME;
    resetDesktopNotificationSupport();
    localStorage.clear();
    resetDesktopNotificationPreferences();
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  it('turns permission on from a click and registers the worker', async () => {
    const user = userEvent.setup();
    const notification = installBrowser('default');
    renderWithProviders(<DesktopNotificationSettings />);
    expect(notification.requestPermission).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Turn on' }));
    await waitFor(() =>
      expect(registerNotificationWorker).toHaveBeenCalledTimes(1),
    );
    expect(await screen.findByText(/on in this browser/)).toBeInTheDocument();
  });

  // Subscribing needs the worker, so it waits for the registration.
  it('subscribes to push once the worker is registered', async () => {
    const user = userEvent.setup();
    installBrowser('default');
    let registered = false;
    vi.mocked(registerNotificationWorker).mockImplementationOnce(() => {
      registered = true;
      return Promise.resolve(null);
    });
    let registeredAtSync: boolean | undefined;
    vi.mocked(syncPushSubscription).mockImplementationOnce(() => {
      registeredAtSync = registered;
      return Promise.resolve();
    });
    renderWithProviders(<DesktopNotificationSettings />);

    await user.click(screen.getByRole('button', { name: 'Turn on' }));

    await waitFor(() => expect(syncPushSubscription).toHaveBeenCalledTimes(1));
    expect(registeredAtSync).toBe(true);
  });

  // Firefox private windows grant the permission but refuse the worker.
  it('a refused worker reports them unsupported', async () => {
    const user = userEvent.setup();
    installBrowser('default');
    Object.assign(navigator.serviceWorker, {
      register: () => Promise.reject(new DOMException('', 'SecurityError')),
    });
    const actual = await vi.importActual<
      typeof import('./desktopNotifications')
    >('./desktopNotifications');
    vi.mocked(registerNotificationWorker).mockImplementationOnce(
      actual.registerNotificationWorker,
    );
    renderWithProviders(<DesktopNotificationSettings />);

    await user.click(screen.getByRole('button', { name: 'Turn on' }));

    expect(
      await screen.findByText(
        'This browser cannot show desktop notifications.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/on in this browser/)).toBeNull();
  });

  // Opened on purpose, so it says how to allow them, and the notice stays.
  it('a refused prompt shows the instructions', async () => {
    const user = userEvent.setup();
    installBrowser('default', 'denied');
    renderWithProviders(<DesktopNotificationSettings />);
    await user.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText(/blocked/)).toBeInTheDocument();
    expect(registerNotificationWorker).not.toHaveBeenCalled();
    expect(syncPushSubscription).not.toHaveBeenCalled();
    expect(isPermissionNoticeDismissed()).toBe(false);
  });

  // One posted with text would stay in the notification centre.
  it('turning message text off closes desktop notifications', async () => {
    const user = userEvent.setup();
    installBrowser('granted');
    setShowMessageText(true);
    renderWithProviders(<DesktopNotificationSettings />);
    const option = screen.getByRole('checkbox', { name: TEXT_OPTION });
    expect(option).toBeChecked();

    await user.click(option);
    expect(getShowMessageText()).toBe(false);
    expect(option).not.toBeChecked();
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
    expect(closeDesktopNotifications).toHaveBeenCalledWith();

    await user.click(option);
    expect(getShowMessageText()).toBe(true);
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
  });

  describe('also when the site is closed', () => {
    const offerPush = () => {
      ENV.plugins.WALDUR_CORE.PUSH_NOTIFICATIONS_ENABLED = true;
      ENV.plugins.WALDUR_CORE.SITE_NAME = SITE_NAME;
      vi.stubGlobal('PushManager', class {});
    };

    it('is on by default, with the help line', () => {
      installBrowser('granted');
      offerPush();
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.getByRole('checkbox', { name: PUSH_OPTION })).toBeChecked();
      expect(
        screen.getByText(
          "Sent through your browser maker's push service. Shows who wrote, never what.",
        ),
      ).toBeInTheDocument();
    });

    // The sync reads the preference, so it has to be saved first.
    it('turning it off saves it, then syncs the subscription', async () => {
      const user = userEvent.setup();
      installBrowser('granted');
      offerPush();
      let savedAtSync: boolean | undefined;
      vi.mocked(syncPushSubscription).mockImplementationOnce(() => {
        savedAtSync = getPushWhenClosed();
        return Promise.resolve();
      });
      renderWithProviders(<DesktopNotificationSettings />);
      const option = screen.getByRole('checkbox', { name: PUSH_OPTION });

      await user.click(option);
      expect(getPushWhenClosed()).toBe(false);
      expect(option).not.toBeChecked();
      expect(syncPushSubscription).toHaveBeenCalledTimes(1);
      expect(savedAtSync).toBe(false);

      await user.click(option);
      expect(getPushWhenClosed()).toBe(true);
      expect(syncPushSubscription).toHaveBeenCalledTimes(2);
    });

    // The switch alone would read on while nothing comes.
    it('says so when the browser is not subscribed', () => {
      installBrowser('granted');
      offerPush();
      vi.mocked(usePushSyncOutcome).mockReturnValue('failed');
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.getByText(PUSH_FAILED)).toBeInTheDocument();
    });

    it('says nothing while it is off', () => {
      installBrowser('granted');
      offerPush();
      setPushWhenClosed(false);
      vi.mocked(usePushSyncOutcome).mockReturnValue('failed');
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.queryByText(PUSH_FAILED)).toBeNull();
    });

    it('says nothing once subscribed', () => {
      installBrowser('granted');
      offerPush();
      vi.mocked(usePushSyncOutcome).mockReturnValue('subscribed');
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.queryByText(PUSH_FAILED)).toBeNull();
    });

    // E.g. an OIDC access-token sign-in: the server refuses it every time.
    it('is hidden when the server refuses this sign-in', () => {
      installBrowser('granted');
      offerPush();
      vi.mocked(usePushSyncOutcome).mockReturnValue('unavailable');
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.queryByRole('checkbox', { name: PUSH_OPTION })).toBeNull();
    });

    it('is hidden when the setting is off', () => {
      installBrowser('granted');
      offerPush();
      ENV.plugins.WALDUR_CORE.PUSH_NOTIFICATIONS_ENABLED = false;
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.queryByRole('checkbox', { name: PUSH_OPTION })).toBeNull();
    });

    it.each(['default', 'denied'] as const)(
      'is hidden while permission is %s',
      (permission) => {
        installBrowser(permission);
        offerPush();
        renderWithProviders(<DesktopNotificationSettings />);
        expect(
          screen.queryByRole('checkbox', { name: PUSH_OPTION }),
        ).toBeNull();
      },
    );

    it('is hidden without push support', () => {
      installBrowser('granted');
      ENV.plugins.WALDUR_CORE.PUSH_NOTIFICATIONS_ENABLED = true;
      renderWithProviders(<DesktopNotificationSettings />);
      expect(screen.queryByRole('checkbox', { name: PUSH_OPTION })).toBeNull();
    });
  });
});
