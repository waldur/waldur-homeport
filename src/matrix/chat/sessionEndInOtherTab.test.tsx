import { act, render, waitFor } from '@testing-library/react';
import { FC, useContext } from 'react';
import { Provider, useSelector } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matrixRoomsOpen, matrixSession } from 'waldur-js-client';

import { followSessionEndInOtherTabs } from '@/auth/authNavigation';
import { setupAuthCore } from '@/core/authCoreSetup';
import { router } from '@/router';
import { resetSession } from '@/store/reducers';
import store from '@/store/store';
import { FakeBroadcastChannel } from '@/test/broadcastChannel';
import { setCurrentUser } from '@/workspace/actions';
import { useUser } from '@/workspace/hooks';
import { getUser } from '@/workspace/selectors';

import { closeDesktopNotifications } from './desktopNotifications';
import { MatrixChatContext } from './MatrixChatContext';
import { MatrixChatProvider } from './MatrixChatProvider';
import { MatrixDesktopNotifications } from './MatrixDesktopNotifications';
import { MatrixChatContextValue } from './types';

// From a sign-out in another tab to this tab's chat, through the real store:
// the auth layer only resets the session, and the chat follows the user.

const h = vi.hoisted(() => ({
  client: null as any,
  createClient: vi.fn(),
}));

vi.mock('matrix-js-sdk', () => {
  class TokenRefreshLogoutError extends Error {}
  class MemoryStore {}
  return {
    createClient: h.createClient,
    MemoryStore,
    TokenRefreshLogoutError,
    ClientEvent: { Sync: 'sync' },
    HttpApiEvent: { SessionLoggedOut: 'Session.logged_out' },
    PendingEventOrdering: { Detached: 'detached' },
  };
});
vi.mock('@/drawer/actions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useDrawer: () => ({ openDrawer: () => undefined }),
}));
vi.mock('./desktopNotifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./desktopNotifications')>()),
  registerNotificationWorker: vi.fn(() => Promise.resolve(null)),
  closeDesktopNotifications: vi.fn(() => Promise.resolve()),
}));

const SESSION = {
  homeserver_url: 'https://chat.example.com',
  matrix_user_id: '@alice:example.com',
  device_id: 'WALDUR_WEB_A',
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  expires_in_ms: 300000,
};

const makeClient = () => ({
  on: vi.fn(),
  removeListener: vi.fn(),
  removeAllListeners: vi.fn(),
  startClient: vi.fn(),
  stopClient: vi.fn(),
  logout: vi.fn(() => Promise.resolve()),
  getRoom: vi.fn(() => ({ getMyMembership: () => 'join' })),
  joinRoom: vi.fn(),
  matrixRTC: { start: vi.fn() },
  http: {
    tokenManager: {
      opts: { refreshToken: 'refresh-1' },
      latestTokenRefreshExpiry: undefined,
      doTokenRefresh: vi.fn(),
    },
  },
});

const installNotificationSupport = () => {
  vi.stubGlobal('Notification', { permission: 'granted' });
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
};

// The receiving tab rebuilds its request headers from the auth storage.
setupAuthCore();

let ctx: MatrixChatContextValue;
const Probe: FC = () => {
  ctx = useContext(MatrixChatContext);
  return null;
};

describe('a sign-out in another tab', () => {
  let stopFollowing: () => void;

  beforeEach(() => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    installNotificationSupport();
    vi.mocked(useUser).mockImplementation(() => useSelector(getUser));
    h.client = makeClient();
    h.createClient.mockReturnValue(h.client);
    vi.mocked(matrixSession).mockResolvedValue({ data: SESSION } as any);
    vi.mocked(matrixRoomsOpen).mockResolvedValue({
      data: { room_id: '!room:example.com' },
    } as any);
    router.stateService.go = vi.fn();
    stopFollowing = followSessionEndInOtherTabs();
  });

  afterEach(() => {
    stopFollowing();
    store.dispatch(resetSession());
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    vi.clearAllMocks();
  });

  it('stops the chat, closes its notifications and leaves the session', async () => {
    store.dispatch(setCurrentUser({ uuid: 'user-1' } as any));
    render(
      <Provider store={store}>
        <MatrixChatProvider>
          <MatrixDesktopNotifications />
          <Probe />
        </MatrixChatProvider>
      </Provider>,
    );
    await act(() => ctx.connect('room-uuid'));
    await waitFor(() => expect(ctx.userId).toBe(SESSION.matrix_user_id));
    vi.mocked(closeDesktopNotifications).mockClear();

    const otherTab = new FakeBroadcastChannel('waldur/auth/session-ended');
    act(() => otherTab.postMessage({ userUuid: 'user-1' }));

    await waitFor(() => expect(h.client.logout).toHaveBeenCalledWith(true));
    expect(ctx.connectionState).toBe('disconnected');
    expect(closeDesktopNotifications).toHaveBeenCalledWith();
    expect(getUser(store.getState())).toBeFalsy();
    expect(router.stateService.go).toHaveBeenCalledWith('login');
    otherTab.close();
  });
});
