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
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
  close: () => void;
}

const fakeNotification = (
  tag: string,
  shown: Omit<FakeNotification, 'tag' | 'close'> = {},
): FakeNotification => ({
  tag,
  ...shown,
  close: vi.fn(),
});

// jsdom has no IndexedDB, and fake-indexeddb isn't a dependency. Requests
// settle in microtasks, as the suite runs on fake timers.
const fakeIndexedDB = () => {
  const stores = new Map<string, { keyPath: string; rows: Map<string, any> }>();
  const later = (run: () => void) => Promise.resolve().then(run);

  const transaction = (store: { keyPath: string; rows: Map<string, any> }) => {
    const tx: any = { done: false };
    let pending = 0;
    const settle = () =>
      later(() => {
        if (pending || tx.done) return;
        tx.done = true;
        tx.oncomplete?.();
      });
    const request = (run: () => unknown) => {
      const req: any = {};
      pending += 1;
      later(() => {
        req.result = run();
        pending -= 1;
        req.onsuccess?.();
        settle();
      });
      return req;
    };
    tx.objectStore = () => ({
      put: (value: any) =>
        request(() => store.rows.set(value[store.keyPath], { ...value })),
      get: (key: string) => request(() => store.rows.get(key)),
      getAll: () => request(() => [...store.rows.values()]),
      delete: (key: string) => request(() => store.rows.delete(key)),
    });
    settle();
    return tx;
  };

  const db = {
    createObjectStore: (name: string, { keyPath }: { keyPath: string }) =>
      stores.set(name, { keyPath, rows: new Map() }),
    transaction: (name: string) => transaction(stores.get(name)),
    close: vi.fn(),
  };
  let created = false;

  return {
    open: vi.fn(() => {
      const req: any = {};
      later(() => {
        req.result = db;
        if (!created) req.onupgradeneeded?.();
        created = true;
        req.onsuccess?.();
      });
      return req;
    }),
    keys: (name: string) => [...(stores.get(name)?.rows.keys() ?? [])],
  };
};

type FakeIndexedDB = ReturnType<typeof fakeIndexedDB>;

const loadWorker = (
  windows: FakeWindow[],
  notifications: FakeNotification[] = [],
  // null for a browser that has none.
  indexedDB: FakeIndexedDB | null = fakeIndexedDB(),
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
    ...(indexedDB && { indexedDB }),
  };
  // The worker's own functions, which the push handler shares.
  const worker = new Function(
    'self',
    'MessageChannel',
    `${source}\nreturn { rememberShown, wasShown };`,
  )(self, FakeMessageChannel) as {
    rememberShown: (eventId: string) => Promise<void>;
    wasShown: (eventId: string) => Promise<boolean>;
  };

  const dispatch = async (type: string, event: object) => {
    const pending: Promise<unknown>[] = [];
    listeners.get(type)({
      ...event,
      waitUntil: (promise: Promise<unknown>) => pending.push(promise),
    });
    await vi.runAllTimersAsync();
    await Promise.all(pending);
    return pending;
  };
  return { self, dispatch, ...worker };
};

const ROOM_URL = 'https://portal.example.com/projects/p1/communication/';

const ask = (overrides: object = {}) => ({
  type: 'waldur-chat-notify',
  tag: 'room:!abc:example.org',
  title: 'Alice mentioned you',
  body: 'Waldur',
  silent: false,
  url: ROOM_URL,
  roomUuid: 'room-uuid',
  eventId: '$ask',
  ...overrides,
});

const clickEvent = (
  data: object = { url: ROOM_URL, roomUuid: 'room-uuid' },
) => ({
  notification: { data, close: vi.fn() },
});

// Mastermind's declarative Web Push payload.
const pushPayload = ({
  notification = {},
  waldur = {},
}: { notification?: object; waldur?: object } = {}) => ({
  web_push: 8030,
  mutable: true,
  notification: {
    title: 'Alice mentioned you',
    body: 'Waldur',
    navigate: ROOM_URL,
    tag: 'room:!abc:example.org',
    silent: false,
    ...notification,
  },
  waldur: {
    v: 1,
    kind: 'mention',
    exp: Math.floor(Date.now() / 1000) + 3600,
    event_id: '$ask',
    room_uuid: 'room-uuid',
    ...waldur,
  },
});

const pushEvent = (payload: unknown) => ({
  data: { json: () => payload },
});

type ShowNotificationCalls = [string, Record<string, unknown>][];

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
        body: 'Waldur',
        silent: true,
        data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$ask' },
      },
    );
  });

  // So the push for the same ask, seconds later, doesn't sound a second time.
  it('remembers the event it showed', async () => {
    const { dispatch, wasShown } = loadWorker([fakeWindow('hidden')]);

    await dispatch('message', { data: ask() });

    expect(await wasShown('$ask')).toBe(true);
    expect(await wasShown('$other')).toBe(false);
  });

  it('does not remember an event a visible tab kept quiet', async () => {
    const { dispatch, wasShown } = loadWorker([fakeWindow('visible')]);

    await dispatch('message', { data: ask() });

    expect(await wasShown('$ask')).toBe(false);
  });

  it('forgets shown events after ten minutes', async () => {
    const indexedDB = fakeIndexedDB();
    const { rememberShown, wasShown } = loadWorker([], [], indexedDB);

    await rememberShown('$old');
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    expect(await wasShown('$old')).toBe(false);

    await rememberShown('$new');
    expect(indexedDB.keys('shown')).toEqual(['$new']);
    expect(await wasShown('$new')).toBe(true);
  });

  // Some private windows refuse storage; the notification matters more.
  it('message settles when IndexedDB never opens', async () => {
    const hung = { open: vi.fn(() => ({})) } as unknown as FakeIndexedDB;
    const { self, dispatch } = loadWorker([fakeWindow('hidden')], [], hung);

    await dispatch('message', { data: ask() });

    expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
  });

  it('still shows without IndexedDB', async () => {
    const { self, dispatch, wasShown } = loadWorker(
      [fakeWindow('hidden')],
      [],
      null,
    );

    await dispatch('message', { data: ask() });

    expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
    expect(await wasShown('$ask')).toBe(false);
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

  describe('push', () => {
    it('shows the pushed notification with no tab', async () => {
      const { self, dispatch } = loadWorker([]);

      const pending = await dispatch('push', pushEvent(pushPayload()));

      // Through waitUntil, or the browser may stop the worker first.
      expect(pending).toHaveLength(1);
      expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        {
          tag: 'room:!abc:example.org',
          body: 'Waldur',
          silent: false,
          renotify: false,
          data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$ask' },
        },
      );
    });

    // The in-page toast is the alert, but every push must show something.
    it('push while a tab is visible is silent', async () => {
      const { self, dispatch } = loadWorker([
        fakeWindow('hidden'),
        fakeWindow('visible'),
      ]);

      await dispatch('push', pushEvent(pushPayload()));

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ silent: true, renotify: false }),
      );
    });

    it('a visible window that is not a Waldur tab does not silence it', async () => {
      const { self, dispatch } = loadWorker([
        fakeWindow('visible', { waldur: false }),
      ]);

      await dispatch('push', pushEvent(pushPayload()));

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ silent: false }),
      );
    });

    it('push for the ask still showing keeps it, silently', async () => {
      // The in-tab one carries the message text when that's turned on.
      const showing = fakeNotification('room:!abc:example.org', {
        title: 'Alice mentioned you',
        body: 'Can you look at the quota?',
        data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$ask' },
      });
      const { self, dispatch } = loadWorker([], [showing]);

      await dispatch(
        'push',
        pushEvent(pushPayload({ notification: { title: 'Mentioned' } })),
      );

      expect(self.registration.getNotifications).toHaveBeenCalledWith({
        tag: 'room:!abc:example.org',
      });
      expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        {
          tag: 'room:!abc:example.org',
          body: 'Can you look at the quota?',
          silent: true,
          renotify: false,
          data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$ask' },
        },
      );
    });

    // An older ask in the same room still sits in the notification centre.
    it('push for a new ask replaces the older one and alerts', async () => {
      const older = fakeNotification('room:!abc:example.org', {
        title: 'Alice mentioned you',
        body: 'Can you look at the quota?',
        data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$older' },
      });
      const { self, dispatch } = loadWorker([], [older]);

      await dispatch(
        'push',
        pushEvent(
          pushPayload({ notification: { title: 'Bob mentioned you' } }),
        ),
      );

      expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Bob mentioned you',
        {
          tag: 'room:!abc:example.org',
          body: 'Waldur',
          silent: false,
          renotify: true,
          data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$ask' },
        },
      );
    });

    // One loaded before this worker's update carries no event id.
    it('push replaces a showing one with no event id as a new ask', async () => {
      const older = fakeNotification('room:!abc:example.org', {
        title: 'Alice mentioned you',
        body: 'Waldur',
        data: { url: ROOM_URL, roomUuid: 'room-uuid' },
      });
      const { self, dispatch } = loadWorker([], [older]);

      await dispatch(
        'push',
        pushEvent(
          pushPayload({ notification: { title: 'Bob mentioned you' } }),
        ),
      );

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Bob mentioned you',
        expect.objectContaining({ silent: false, renotify: true }),
      );
    });

    it('push for a new ask while a tab is visible replaces it silently', async () => {
      const older = fakeNotification('room:!abc:example.org', {
        title: 'Alice mentioned you',
        body: 'Waldur',
        data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$older' },
      });
      const { self, dispatch } = loadWorker([fakeWindow('visible')], [older]);

      await dispatch(
        'push',
        pushEvent(
          pushPayload({ notification: { title: 'Bob mentioned you' } }),
        ),
      );

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Bob mentioned you',
        expect.objectContaining({ silent: true, renotify: false }),
      );
    });

    it('push fills in data the showing notification lacks', async () => {
      const showing = fakeNotification('room:!abc:example.org', {
        title: 'Alice mentioned you',
        body: 'Waldur',
        data: { roomUuid: 'room-uuid', eventId: '$ask' },
      });
      const { self, dispatch } = loadWorker([], [showing]);

      await dispatch('push', pushEvent(pushPayload()));

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({
          data: { url: ROOM_URL, roomUuid: 'room-uuid', eventId: '$ask' },
        }),
      );
    });

    // A hidden tab showed it and it was dismissed unread: never sound twice.
    it('push for a shown event is silent', async () => {
      const { self, dispatch, rememberShown } = loadWorker([]);
      await rememberShown('$ask');

      await dispatch('push', pushEvent(pushPayload()));

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ silent: true }),
      );
    });

    it('remembers the event a push showed', async () => {
      const { dispatch, wasShown } = loadWorker([]);

      await dispatch('push', pushEvent(pushPayload()));

      expect(await wasShown('$ask')).toBe(true);
    });

    // Older WebKit builds have left the open with no event at all.
    it('push still shows when IndexedDB never opens', async () => {
      const hung = { open: vi.fn(() => ({})) } as unknown as FakeIndexedDB;
      const { self, dispatch } = loadWorker([], [], hung);

      const pending = await dispatch('push', pushEvent(pushPayload()));

      expect(pending).toHaveLength(1);
      expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ silent: false }),
      );
    });

    it('push shows a generic notification when showing it fails', async () => {
      const { self, dispatch } = loadWorker([]);
      self.registration.showNotification.mockImplementationOnce(() =>
        Promise.reject(new TypeError('bad options')),
      );

      const pending = await dispatch('push', pushEvent(pushPayload()));

      expect(pending).toHaveLength(1);
      expect(self.registration.showNotification).toHaveBeenCalledTimes(2);
      expect(self.registration.showNotification).toHaveBeenLastCalledWith(
        'portal.example.com',
        {
          tag: 'waldur-generic',
          body: '',
          silent: true,
          data: { url: 'https://portal.example.com/' },
        },
      );
    });

    // Before any promise exists, so no .catch on one would see it.
    it('push shows a generic notification when a step throws', async () => {
      const { self, dispatch } = loadWorker([]);
      self.registration.getNotifications.mockImplementation(() => {
        throw new Error('getNotifications');
      });

      const pending = await dispatch('push', pushEvent(pushPayload()));

      expect(pending).toHaveLength(1);
      expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'portal.example.com',
        expect.objectContaining({ tag: 'waldur-generic' }),
      );
    });

    it('push still shows without IndexedDB', async () => {
      const { self, dispatch } = loadWorker([], [], null);

      await dispatch('push', pushEvent(pushPayload()));

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ silent: false }),
      );
    });

    // Quota rules: a push the worker doesn't show costs the subscription.
    it('expired push still shows, silently', async () => {
      const { self, dispatch } = loadWorker([]);

      await dispatch(
        'push',
        pushEvent(
          pushPayload({
            waldur: { exp: Math.floor(Date.now() / 1000) - 60 },
          }),
        ),
      );

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ silent: true }),
      );
    });

    it('malformed push shows a generic notification', async () => {
      const generic = (title: string, url = 'https://portal.example.com/') => [
        title,
        {
          tag: 'waldur-generic',
          body: '',
          silent: true,
          renotify: false,
          data: { url },
        },
      ];
      const cases: [unknown, unknown[]][] = [
        [
          {
            data: {
              json: () => {
                throw new SyntaxError('Unexpected token');
              },
            },
          },
          generic('portal.example.com'),
        ],
        [{ data: null }, generic('portal.example.com')],
        [pushEvent('not an object'), generic('portal.example.com')],
        [
          pushEvent(
            pushPayload({
              notification: { navigate: 42, silent: undefined },
              waldur: { v: 2 },
            }),
          ),
          generic('Alice mentioned you'),
        ],
        [
          pushEvent(
            pushPayload({ notification: { title: '', silent: undefined } }),
          ),
          generic('portal.example.com', ROOM_URL),
        ],
      ];
      for (const [event, expected] of cases) {
        const { self, dispatch } = loadWorker([]);

        await dispatch('push', event as object);

        expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
        expect(self.registration.showNotification).toHaveBeenCalledWith(
          ...expected,
        );
      }
    });

    it('malformed push may ask to sound', async () => {
      const { self, dispatch } = loadWorker([]);

      await dispatch(
        'push',
        pushEvent(
          pushPayload({ notification: { silent: false }, waldur: { v: 2 } }),
        ),
      );

      expect(self.registration.showNotification).toHaveBeenCalledWith(
        'Alice mentioned you',
        expect.objectContaining({ tag: 'waldur-generic', silent: false }),
      );
    });

    it('a pushed notification opens its room on click', async () => {
      const { self, dispatch } = loadWorker([]);
      await dispatch('push', pushEvent(pushPayload()));
      const [, options] = (
        self.registration.showNotification.mock
          .calls as unknown as ShowNotificationCalls
      )[0];

      await dispatch('notificationclick', clickEvent(options.data as object));

      expect(self.clients.openWindow).toHaveBeenCalledWith(ROOM_URL);
    });

    it('a pushed notification focuses a Waldur tab on click', async () => {
      const tab = fakeWindow('hidden');
      const { self, dispatch } = loadWorker([tab]);
      await dispatch('push', pushEvent(pushPayload()));
      const [, options] = (
        self.registration.showNotification.mock
          .calls as unknown as ShowNotificationCalls
      )[0];

      await dispatch('notificationclick', clickEvent(options.data as object));

      expect(tab.postMessage).toHaveBeenCalledWith(OPEN_ROOM);
      expect(tab.focus).toHaveBeenCalled();
    });
  });
});
