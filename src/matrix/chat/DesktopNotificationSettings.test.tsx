import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  getShowMessageText,
  isPermissionNoticeDismissed,
  resetDesktopNotificationPreferences,
  setShowMessageText,
} from './desktopNotificationPreferences';
import {
  closeDesktopNotifications,
  registerNotificationWorker,
  resetDesktopNotificationSupport,
} from './desktopNotifications';
import { DesktopNotificationSettings } from './DesktopNotificationSettings';

vi.mock('./desktopNotifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./desktopNotifications')>()),
  registerNotificationWorker: vi.fn(() => Promise.resolve(null)),
  closeDesktopNotifications: vi.fn(() => Promise.resolve()),
}));

const TEXT_OPTION = 'Show message text in desktop notifications';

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
  });

  afterEach(() => {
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
});
