import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  markHiddenAsk,
  markOwnMessageSent,
  resetDesktopNotificationPreferences,
} from './desktopNotificationPreferences';
import {
  registerNotificationWorker,
  resetDesktopNotificationSupport,
} from './desktopNotifications';
import { MatrixDesktopNotificationsNotice } from './MatrixDesktopNotificationsNotice';

vi.mock('./desktopNotifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./desktopNotifications')>()),
  registerNotificationWorker: vi.fn(() => Promise.resolve(null)),
}));

const TITLE = "Don't miss replies";

// The browser updates the permission before the prompt's promise resolves.
const installBrowser = (
  permission: NotificationPermission = 'default',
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

describe('MatrixDesktopNotificationsNotice', () => {
  beforeEach(() => {
    vi.mocked(registerNotificationWorker).mockClear();
  });

  afterEach(() => {
    resetDesktopNotificationSupport();
    localStorage.clear();
    resetDesktopNotificationPreferences();
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  it('not shown on first load', () => {
    installBrowser();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('shown after my first sent message', () => {
    installBrowser();
    render(<MatrixDesktopNotificationsNotice />);
    act(() => markOwnMessageSent());
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument();
  });

  it('shown after a hidden ask', () => {
    installBrowser();
    render(<MatrixDesktopNotificationsNotice />);
    act(() => markHiddenAsk());
    expect(screen.getByText(TITLE)).toBeInTheDocument();
  });

  it('button requests permission only on click', async () => {
    const user = userEvent.setup();
    const notification = installBrowser();
    markOwnMessageSent();
    render(<MatrixDesktopNotificationsNotice />);
    expect(notification.requestPermission).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(notification.requestPermission).toHaveBeenCalledTimes(1);
    // So that this tab counts at once, and the first notification can post.
    await waitFor(() =>
      expect(registerNotificationWorker).toHaveBeenCalledTimes(1),
    );
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  // They just said no: the instructions would only nag.
  it('a refused prompt drops the notice for good', async () => {
    const user = userEvent.setup();
    installBrowser('default', 'denied');
    markOwnMessageSent();
    const view = render(<MatrixDesktopNotificationsNotice />);
    await user.click(screen.getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
    expect(registerNotificationWorker).not.toHaveBeenCalled();

    view.unmount();
    resetDesktopNotificationPreferences();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('dismiss is remembered', async () => {
    const user = userEvent.setup();
    installBrowser();
    markHiddenAsk();
    const view = render(<MatrixDesktopNotificationsNotice />);
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(TITLE)).toBeNull();

    // A reload reads storage again.
    view.unmount();
    resetDesktopNotificationPreferences();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('denied shows instructions', () => {
    const notification = installBrowser('denied');
    markHiddenAsk();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.getByText(/blocked/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull();
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });

  it('hidden when unsupported', () => {
    markOwnMessageSent();
    markHiddenAsk();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('hidden once the browser refuses the worker', async () => {
    installBrowser();
    Object.assign(navigator.serviceWorker, {
      register: () => Promise.reject(new DOMException('', 'SecurityError')),
    });
    markOwnMessageSent();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.getByText(TITLE)).toBeInTheDocument();

    const actual = await vi.importActual<
      typeof import('./desktopNotifications')
    >('./desktopNotifications');
    await act(() => actual.registerNotificationWorker());

    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('hidden once granted', () => {
    installBrowser('granted');
    markOwnMessageSent();
    render(<MatrixDesktopNotificationsNotice />);
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
