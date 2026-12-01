import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openSupportDrawer } from '@/support/openSupportDrawer';

import { setLocalScreenShare } from './call/localScreenShare';
import {
  resetDesktopNotificationPreferences,
  setShowMessageText,
} from './desktopNotificationPreferences';
import {
  closeDesktopNotifications,
  registerNotificationWorker,
} from './desktopNotifications';
import { MatrixDesktopNotifications } from './MatrixDesktopNotifications';

const h = vi.hoisted(() => ({
  userId: null as string | null,
  openDrawer: () => undefined,
}));

vi.mock('./useMatrixClient', () => ({
  useMatrixClient: () => ({ userId: h.userId }),
}));
vi.mock('@/drawer/actions', () => ({
  useDrawer: () => ({ openDrawer: h.openDrawer }),
}));
vi.mock('@/support/openSupportDrawer', () => ({
  openSupportDrawer: vi.fn(),
}));
vi.mock('./desktopNotifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./desktopNotifications')>()),
  registerNotificationWorker: vi.fn(() => Promise.resolve(null)),
  closeDesktopNotifications: vi.fn(() => Promise.resolve()),
}));

const installBrowser = (permission: NotificationPermission = 'granted') => {
  const notification = {
    permission,
    requestPermission: vi.fn(() => Promise.resolve('granted')),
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
  const container = new EventTarget();
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: container,
  });
  return { notification, container };
};

const postFromWorker = (container: EventTarget, data: unknown) =>
  container.dispatchEvent(new MessageEvent('message', { data }));

describe('MatrixDesktopNotifications', () => {
  beforeEach(() => {
    h.userId = '@me:x';
    vi.mocked(openSupportDrawer).mockClear();
    vi.mocked(registerNotificationWorker).mockClear();
    vi.mocked(closeDesktopNotifications).mockClear();
  });

  afterEach(() => {
    setLocalScreenShare(false);
    localStorage.clear();
    resetDesktopNotificationPreferences();
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  it('click message opens the room', () => {
    const { container } = installBrowser();
    render(<MatrixDesktopNotifications />);
    postFromWorker(container, { type: 'waldur-chat-ping' });
    expect(openSupportDrawer).not.toHaveBeenCalled();

    postFromWorker(container, {
      type: 'waldur-chat-open-room',
      roomUuid: 'room-uuid',
    });
    expect(openSupportDrawer).toHaveBeenCalledWith(h.openDrawer, {
      defaultRoomUuid: 'room-uuid',
    });
  });

  it('stops listening on unmount', () => {
    const { container } = installBrowser();
    render(<MatrixDesktopNotifications />).unmount();
    postFromWorker(container, {
      type: 'waldur-chat-open-room',
      roomUuid: 'room-uuid',
    });
    expect(openSupportDrawer).not.toHaveBeenCalled();
  });

  // A click on one of them would open a room in someone else's session.
  it('closes on user change', () => {
    installBrowser();
    const view = render(<MatrixDesktopNotifications />);
    expect(closeDesktopNotifications).not.toHaveBeenCalled();

    h.userId = '@other:x';
    view.rerender(<MatrixDesktopNotifications />);
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
    expect(closeDesktopNotifications).toHaveBeenCalledWith();

    view.unmount();
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(2);
  });

  it('closes on logout', () => {
    installBrowser();
    const view = render(<MatrixDesktopNotifications />);
    h.userId = null;
    view.rerender(<MatrixDesktopNotifications />);
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
  });

  // The other tabs' notifications are for the same person.
  it('keeps them when this tab signs in', () => {
    installBrowser();
    h.userId = null;
    const view = render(<MatrixDesktopNotifications />);
    h.userId = '@me:x';
    view.rerender(<MatrixDesktopNotifications />);
    expect(closeDesktopNotifications).not.toHaveBeenCalled();
  });

  // One posted with text before the share would stay in the notification
  // centre, or on screen with macOS's Alerts style.
  it('closes text notifications when sharing starts', () => {
    installBrowser();
    setShowMessageText(true);
    render(<MatrixDesktopNotifications />);
    expect(closeDesktopNotifications).not.toHaveBeenCalled();

    act(() => setLocalScreenShare(true));
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
    expect(closeDesktopNotifications).toHaveBeenCalledWith();
  });

  it('closes them when another tab starts sharing', () => {
    installBrowser();
    setShowMessageText(true);
    render(<MatrixDesktopNotifications />);
    act(() => {
      localStorage.setItem('waldur/chat/screen-share', String(Date.now()));
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'waldur/chat/screen-share' }),
      );
    });
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
  });

  it('leaves them when sharing starts with text off', () => {
    installBrowser();
    render(<MatrixDesktopNotifications />);
    act(() => setLocalScreenShare(true));
    expect(closeDesktopNotifications).not.toHaveBeenCalled();
  });

  // The worker counts a tab as Waldur's only when it answers the ping.
  it('registers the worker in every tab once permission is granted', () => {
    installBrowser('granted');
    const view = render(<MatrixDesktopNotifications />);
    view.rerender(<MatrixDesktopNotifications />);
    expect(registerNotificationWorker).toHaveBeenCalledTimes(1);
  });

  // A tab opened before the grant in another tab must count as Waldur's too.
  it("answers the worker's ping before permission is granted", () => {
    const { container } = installBrowser('default');
    render(<MatrixDesktopNotifications />);
    const port = { postMessage: vi.fn() };
    container.dispatchEvent(
      Object.assign(new Event('message'), {
        data: { type: 'waldur-chat-ping' },
        ports: [port],
      }),
    );
    expect(port.postMessage).toHaveBeenCalledTimes(1);
    expect(registerNotificationWorker).not.toHaveBeenCalled();
  });

  it('neither registers nor asks before permission is granted', () => {
    const { notification } = installBrowser('default');
    render(<MatrixDesktopNotifications />);
    expect(registerNotificationWorker).not.toHaveBeenCalled();
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });

  it('does nothing where notifications are unsupported', () => {
    render(<MatrixDesktopNotifications />).unmount();
    expect(registerNotificationWorker).not.toHaveBeenCalled();
    expect(closeDesktopNotifications).not.toHaveBeenCalled();
  });
});
