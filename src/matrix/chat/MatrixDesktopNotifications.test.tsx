import { act, render as rtlRender } from '@testing-library/react';
import { ReactElement, ReactNode } from 'react';
import { Provider } from 'react-redux';
import { combineReducers, createStore, Store } from 'redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from 'waldur-js-client';

import { openSupportDrawer } from '@/support/openSupportDrawer';
import { setCurrentUser } from '@/workspace/actions';
import { reducer as workspace } from '@/workspace/reducers';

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
import {
  followPushRemovalInOtherTabs,
  syncPushSubscription,
} from './pushSubscription';

const h = vi.hoisted(() => ({
  userId: null as string | null,
  openDrawer: () => undefined,
}));

// The real selector, so the tests switch user through the store as the app
// does, not through a mocked hook.
vi.unmock('@/workspace/hooks');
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

const stopFollowing = vi.fn();

vi.mock('./pushSubscription', () => ({
  syncPushSubscription: vi.fn(() => Promise.resolve()),
  followPushRemovalInOtherTabs: vi.fn(() => stopFollowing),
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

let store: Store;

const render = (ui: ReactElement) =>
  rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    ),
  });

const signIn = (uuid: string | undefined) =>
  act(() => {
    store.dispatch(
      setCurrentUser(uuid ? ({ uuid } as User) : (undefined as User)),
    );
  });

// Lets a sync chained on the registration run, so "not called" means it.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const postFromWorker = (container: EventTarget, data: unknown) =>
  container.dispatchEvent(new MessageEvent('message', { data }));

describe('MatrixDesktopNotifications', () => {
  beforeEach(() => {
    h.userId = '@me:x';
    store = createStore(combineReducers({ workspace }));
    signIn('user-1');
    vi.mocked(openSupportDrawer).mockClear();
    vi.mocked(registerNotificationWorker).mockClear();
    vi.mocked(closeDesktopNotifications).mockClear();
    vi.mocked(syncPushSubscription).mockClear();
  });

  afterEach(() => {
    setLocalScreenShare(false);
    localStorage.clear();
    resetDesktopNotificationPreferences();
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  // In every tab that may sync: a logout elsewhere must stop it.
  it('follows push removal in other tabs while mounted', () => {
    installBrowser('default');
    vi.mocked(followPushRemovalInOtherTabs).mockClear();
    stopFollowing.mockClear();
    const { unmount } = render(<MatrixDesktopNotifications />);
    expect(followPushRemovalInOtherTabs).toHaveBeenCalledTimes(1);

    unmount();
    expect(stopFollowing).toHaveBeenCalledTimes(1);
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

  // On every load: the POST is idempotent and moves a shared browser to
  // whoever signed in last.
  it('syncs push once the worker is registered', async () => {
    installBrowser('granted');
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

    render(<MatrixDesktopNotifications />);

    await vi.waitFor(() =>
      expect(syncPushSubscription).toHaveBeenCalledTimes(1),
    );
    expect(registeredAtSync).toBe(true);
  });

  // A subscription left from before the permission was revoked.
  it('syncs push without registering when permission is not granted', async () => {
    installBrowser('denied');
    render(<MatrixDesktopNotifications />);
    await vi.waitFor(() =>
      expect(syncPushSubscription).toHaveBeenCalledTimes(1),
    );
    expect(registerNotificationWorker).not.toHaveBeenCalled();
  });

  // A signed-out page has no token to post with.
  it('does not sync push while signed out', async () => {
    installBrowser('granted');
    signIn(undefined);
    render(<MatrixDesktopNotifications />);
    await flush();
    expect(registerNotificationWorker).toHaveBeenCalledTimes(1);
    expect(syncPushSubscription).not.toHaveBeenCalled();
  });

  // The Matrix session starts only with an active room or an opened chat,
  // and someone in no room yet is who an "added to a chat" push is for.
  it('syncs push without a Matrix session', async () => {
    installBrowser('granted');
    h.userId = null;
    render(<MatrixDesktopNotifications />);
    await vi.waitFor(() =>
      expect(syncPushSubscription).toHaveBeenCalledTimes(1),
    );
  });

  // An in-app logout removed the subscription and doesn't reload the page,
  // and the providers stay mounted; impersonation switches user the same way.
  it('syncs push again when someone signs in without a reload', async () => {
    installBrowser('granted');
    render(<MatrixDesktopNotifications />);
    await vi.waitFor(() =>
      expect(syncPushSubscription).toHaveBeenCalledTimes(1),
    );

    signIn(undefined);
    await flush();
    expect(syncPushSubscription).toHaveBeenCalledTimes(1);

    signIn('user-2');
    await vi.waitFor(() =>
      expect(syncPushSubscription).toHaveBeenCalledTimes(2),
    );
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

  it('does nothing where notifications are unsupported', async () => {
    render(<MatrixDesktopNotifications />).unmount();
    await flush();
    expect(registerNotificationWorker).not.toHaveBeenCalled();
    expect(syncPushSubscription).not.toHaveBeenCalled();
    expect(closeDesktopNotifications).not.toHaveBeenCalled();
  });
});
