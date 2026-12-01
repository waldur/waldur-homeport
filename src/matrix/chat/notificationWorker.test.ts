import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import source from '../../../public/notification-sw.js?raw';

// public/notification-sw.js is served as-is, so it is exercised as source text
// against a stubbed service worker global.
interface FakePort {
  postMessage: (data: unknown) => void;
}

class FakeMessageChannel {
  port1 = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    close: vi.fn(),
  };
  port2: FakePort = {
    postMessage: (data) => this.port1.onmessage?.({ data }),
  };
}

// A Waldur tab answers the worker's ping; any other same-origin window (admin,
// API, docs, micro-apps) doesn't.
const fakeWindow = (
  visibilityState: DocumentVisibilityState,
  { waldur = true } = {},
) => {
  const win = {
    postMessage: vi.fn((message: { type: string }, ports?: FakePort[]) => {
      if (waldur && message.type === 'waldur-chat-ping') {
        ports[0].postMessage({ visible: visibilityState === 'visible' });
      }
    }),
    focus: vi.fn(() => Promise.resolve(win)),
  };
  return win;
};

type FakeWindow = ReturnType<typeof fakeWindow>;

interface FakeNotification {
  tag: string;
  close: () => void;
}

const fakeNotification = (tag: string): FakeNotification => ({
  tag,
  close: vi.fn(),
});

const loadWorker = (
  windows: FakeWindow[],
  notifications: FakeNotification[] = [],
) => {
  const listeners = new Map<string, (event: object) => void>();
  const self = {
    addEventListener: (type: string, listener: (event: object) => void) => {
      listeners.set(type, listener);
    },
    registration: {
      scope: 'https://portal.example.com/',
      showNotification: vi.fn(() => Promise.resolve()),
      getNotifications: vi.fn(({ tag }: { tag?: string } = {}) =>
        Promise.resolve(
          notifications.filter(
            (notification) => !tag || notification.tag === tag,
          ),
        ),
      ),
    },
    clients: {
      matchAll: vi.fn(() => Promise.resolve(windows)),
      openWindow: vi.fn(() => Promise.resolve(null)),
      claim: vi.fn(() => Promise.resolve()),
    },
    skipWaiting: vi.fn(() => Promise.resolve()),
  };
  new Function('self', 'MessageChannel', source)(self, FakeMessageChannel);

  const dispatch = async (type: string, event: object) => {
    const pending: Promise<unknown>[] = [];
    listeners.get(type)({
      ...event,
      waitUntil: (promise: Promise<unknown>) => pending.push(promise),
    });
    await vi.runAllTimersAsync();
    await Promise.all(pending);
  };
  return { self, dispatch };
};

const ROOM_URL = 'https://portal.example.com/projects/p1/communication/';

const ask = (overrides: object = {}) => ({
  type: 'waldur-chat-notify',
  tag: 'room:!abc:example.org',
  title: 'Alice mentioned you',
  body: 'Project X',
  silent: false,
  url: ROOM_URL,
  roomUuid: 'room-uuid',
  ...overrides,
});

const clickEvent = (
  data: object = { url: ROOM_URL, roomUuid: 'room-uuid' },
) => ({
  notification: { data, close: vi.fn() },
});

const OPEN_ROOM = { type: 'waldur-chat-open-room', roomUuid: 'room-uuid' };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('notification-sw.js', () => {
  // A pinned tab would otherwise keep the old worker until every Waldur tab
  // closed, and new page code would talk to it.
  it('a new version takes over at once', async () => {
    const { self, dispatch } = loadWorker([]);

    await dispatch('install', {});
    expect(self.skipWaiting).toHaveBeenCalled();

    await dispatch('activate', {});
    expect(self.clients.claim).toHaveBeenCalled();
  });

  it('worker shows nothing while a window is visible', async () => {
    const { self, dispatch } = loadWorker([
      fakeWindow('hidden'),
      fakeWindow('visible'),
    ]);

    await dispatch('message', { data: ask() });

    expect(self.clients.matchAll).toHaveBeenCalledWith({
      type: 'window',
      includeUncontrolled: true,
    });
    expect(self.registration.showNotification).not.toHaveBeenCalled();
  });

  it('worker shows when all windows are hidden', async () => {
    const { self, dispatch } = loadWorker([
      fakeWindow('hidden'),
      fakeWindow('hidden'),
    ]);

    await dispatch('message', { data: ask({ silent: true }) });

    expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      'Alice mentioned you',
      {
        tag: 'room:!abc:example.org',
        body: 'Project X',
        silent: true,
        data: { url: ROOM_URL, roomUuid: 'room-uuid' },
      },
    );
  });

  it('a visible window that is not a Waldur tab does not block it', async () => {
    const { self, dispatch } = loadWorker([
      fakeWindow('visible', { waldur: false }),
      fakeWindow('hidden'),
    ]);

    await dispatch('message', { data: ask() });

    expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
  });

  it('same tag replaces', async () => {
    const { self, dispatch } = loadWorker([fakeWindow('hidden')]);

    await dispatch('message', { data: ask({ title: 'Alice mentioned you' }) });
    await dispatch('message', { data: ask({ title: 'Bob mentioned you' }) });

    const calls = self.registration.showNotification.mock.calls as unknown as [
      string,
      { tag: string },
    ][];
    expect(calls.map(([title, options]) => [title, options.tag])).toEqual([
      ['Alice mentioned you', 'room:!abc:example.org'],
      ['Bob mentioned you', 'room:!abc:example.org'],
    ]);
  });

  it('click focuses a window and asks it to open the room', async () => {
    const first = fakeWindow('hidden');
    const second = fakeWindow('hidden');
    const { self, dispatch } = loadWorker([first, second]);
    const event = clickEvent();

    await dispatch('notificationclick', event);

    expect(event.notification.close).toHaveBeenCalled();
    expect(first.focus).toHaveBeenCalled();
    expect(first.postMessage).toHaveBeenCalledWith(OPEN_ROOM);
    expect(second.focus).not.toHaveBeenCalled();
    expect(second.postMessage).not.toHaveBeenCalledWith(OPEN_ROOM);
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('click focuses the first Waldur tab, not another window', async () => {
    const admin = fakeWindow('visible', { waldur: false });
    const tab = fakeWindow('hidden');
    const { self, dispatch } = loadWorker([admin, tab]);

    await dispatch('notificationclick', clickEvent());

    expect(admin.focus).not.toHaveBeenCalled();
    expect(admin.postMessage).not.toHaveBeenCalledWith(OPEN_ROOM);
    expect(tab.focus).toHaveBeenCalled();
    expect(tab.postMessage).toHaveBeenCalledWith(OPEN_ROOM);
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('click opens the URL with no window', async () => {
    const { self, dispatch } = loadWorker([]);
    const event = clickEvent();

    await dispatch('notificationclick', event);

    expect(event.notification.close).toHaveBeenCalled();
    expect(self.clients.openWindow).toHaveBeenCalledWith(ROOM_URL);
  });

  it('click opens the URL when no Waldur tab answers', async () => {
    const admin = fakeWindow('visible', { waldur: false });
    const { self, dispatch } = loadWorker([admin]);

    await dispatch('notificationclick', clickEvent());

    expect(admin.focus).not.toHaveBeenCalled();
    expect(self.clients.openWindow).toHaveBeenCalledWith(ROOM_URL);
  });

  // Sent on logout: the page may unload before its own close settles.
  it('close message closes them all', async () => {
    const room = fakeNotification('room:!abc:example.org');
    const other = fakeNotification('room:!def:example.org');
    const { self, dispatch } = loadWorker([], [room, other]);

    await dispatch('message', { data: { type: 'waldur-chat-close' } });

    expect(self.registration.getNotifications).toHaveBeenCalledWith({});
    expect(room.close).toHaveBeenCalledTimes(1);
    expect(other.close).toHaveBeenCalledTimes(1);
    expect(self.registration.showNotification).not.toHaveBeenCalled();
  });

  it('close message with a tag closes only that one', async () => {
    const room = fakeNotification('room:!abc:example.org');
    const other = fakeNotification('room:!def:example.org');
    const { self, dispatch } = loadWorker([], [room, other]);

    await dispatch('message', {
      data: { type: 'waldur-chat-close', tag: 'room:!abc:example.org' },
    });

    expect(self.registration.getNotifications).toHaveBeenCalledWith({
      tag: 'room:!abc:example.org',
    });
    expect(room.close).toHaveBeenCalledTimes(1);
    expect(other.close).not.toHaveBeenCalled();
  });

  it('click opens the portal, not a URL outside it', async () => {
    // Any script on the origin can show a notification through the
    // registration, so a click must not lead off the portal.
    for (const url of [
      'https://evil.example/login',
      'https://portal.example.com.evil.example/',
      'javascript:alert(1)',
    ]) {
      const { self, dispatch } = loadWorker([]);

      await dispatch('notificationclick', clickEvent({ url, roomUuid: 'x' }));

      expect(self.clients.openWindow).toHaveBeenCalledWith(
        'https://portal.example.com/',
      );
    }
  });

  it('click with no Waldur tab and no URL opens nothing', async () => {
    const { self, dispatch } = loadWorker([
      fakeWindow('visible', { waldur: false }),
    ]);
    const event = clickEvent({ roomUuid: 'room-uuid' });

    await dispatch('notificationclick', event);

    expect(event.notification.close).toHaveBeenCalled();
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });
});
