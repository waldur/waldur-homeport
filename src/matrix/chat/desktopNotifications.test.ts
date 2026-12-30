import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  closeDesktopNotifications,
  getDesktopPermission,
  isDesktopNotificationSupported,
  notifyDesktop,
  registerNotificationWorker,
  requestDesktopPermission,
  resetDesktopNotificationSupport,
  roomTag,
} from './desktopNotifications';

interface FakeServiceWorker {
  register?: (...args: unknown[]) => Promise<unknown>;
  ready?: Promise<unknown>;
  getRegistration?: () => Promise<unknown>;
  controller?: { postMessage: (message: unknown) => void } | null;
}

const installBrowser = (
  serviceWorker: FakeServiceWorker,
  permission: NotificationPermission = 'granted',
) => {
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
  const container = Object.assign(new EventTarget(), serviceWorker);
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: container,
  });
  return { notification, container };
};

const deferred = <T>() => {
  let resolve: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const ask = {
  tag: roomTag('!abc:example.org'),
  title: 'Alice mentioned you',
  body: 'Waldur',
  silent: false,
  url: 'https://portal.example.com/projects/p1/communication/',
  roomUuid: 'room-uuid',
  eventId: '$ask',
};

afterEach(() => {
  resetDesktopNotificationSupport();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  window.history.pushState({}, '', '/');
});

describe('desktopNotifications', () => {
  it('unsupported browser', async () => {
    expect(isDesktopNotificationSupported()).toBe(false);
    expect(getDesktopPermission()).toBe('unsupported');
    await expect(registerNotificationWorker()).resolves.toBeNull();

    installBrowser({
      register: () => Promise.reject(new DOMException('', 'SecurityError')),
    });
    expect(isDesktopNotificationSupported()).toBe(true);
    await expect(registerNotificationWorker()).resolves.toBeNull();
  });

  // Firefox private windows: the permission can still be granted, but nothing
  // can ever show, so nothing may offer it.
  it('a refused register hides them for the page', async () => {
    installBrowser({
      register: () => Promise.reject(new DOMException('', 'SecurityError')),
    });
    expect(getDesktopPermission()).toBe('granted');

    await expect(registerNotificationWorker()).resolves.toBeNull();

    expect(isDesktopNotificationSupported()).toBe(false);
    expect(getDesktopPermission()).toBe('unsupported');
  });

  // index.html has no <base> (the CSP refuses one), so the page's own URL
  // must not decide where the worker lives.
  it('registers the worker at the app root from a nested page', async () => {
    window.history.pushState({}, '', '/chat/notifications/');
    const registration = { active: null };
    const register = vi.fn(() => Promise.resolve(registration));
    installBrowser({ register });

    await expect(registerNotificationWorker()).resolves.toBe(registration);
    expect(register).toHaveBeenCalledWith(
      `${window.location.origin}/notification-sw.js`,
      { scope: '/' },
    );
  });

  it('registers the worker under the base the app was built for', async () => {
    vi.stubEnv('BASE_URL', '/portal/');
    window.history.pushState({}, '', '/portal/projects/p/');
    const register = vi.fn(() => Promise.resolve({ active: null }));
    installBrowser({ register });

    await registerNotificationWorker();
    expect(register).toHaveBeenCalledWith(
      `${window.location.origin}/portal/notification-sw.js`,
      { scope: '/portal/' },
    );
  });

  it("answers the worker's ping with this tab's visibility", async () => {
    const { container } = installBrowser({
      register: () => Promise.resolve({ active: null }),
    });
    await registerNotificationWorker();
    await registerNotificationWorker();
    const ping = (port: { postMessage: () => void }) =>
      container.dispatchEvent(
        Object.assign(new Event('message'), {
          data: { type: 'waldur-chat-ping' },
          ports: [port],
        }),
      );
    const visibility = vi.spyOn(document, 'visibilityState', 'get');

    const visiblePort = { postMessage: vi.fn() };
    visibility.mockReturnValue('visible');
    ping(visiblePort);
    const hiddenPort = { postMessage: vi.fn() };
    visibility.mockReturnValue('hidden');
    ping(hiddenPort);

    expect(visiblePort.postMessage).toHaveBeenCalledTimes(1);
    expect(visiblePort.postMessage).toHaveBeenCalledWith({ visible: true });
    expect(hiddenPort.postMessage).toHaveBeenCalledTimes(1);
    expect(hiddenPort.postMessage).toHaveBeenCalledWith({ visible: false });
  });

  it('first notification after a fresh register still posts', async () => {
    const ready = deferred<{ active: { postMessage: () => void } }>();
    installBrowser({
      register: () => Promise.resolve({ active: null }),
      getRegistration: () => Promise.resolve({ active: null }),
      ready: ready.promise,
    });
    await registerNotificationWorker();

    const sent = notifyDesktop(ask);
    const postMessage = vi.fn();
    ready.resolve({ active: { postMessage } });
    await sent;

    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({
      type: 'waldur-chat-notify',
      ...ask,
    });
  });

  it('no registration: notify and close resolve and post nothing', async () => {
    const postMessage = vi.fn();
    const getNotifications = vi.fn(() => Promise.resolve([]));
    installBrowser({
      register: () => Promise.reject(new TypeError('404')),
      getRegistration: () => Promise.resolve(undefined),
      // In a browser ready never settles while nothing is registered; here it
      // resolves so that any use of it shows up as a call.
      ready: Promise.resolve({ active: { postMessage }, getNotifications }),
    });
    await expect(registerNotificationWorker()).resolves.toBeNull();

    await expect(notifyDesktop(ask)).resolves.toBeUndefined();
    await expect(closeDesktopNotifications()).resolves.toBeUndefined();
    expect(postMessage).not.toHaveBeenCalled();
    expect(getNotifications).not.toHaveBeenCalled();
  });

  it('close and notify never reject', async () => {
    const registration = {
      active: { postMessage: vi.fn() },
      getNotifications: () => Promise.reject(new TypeError('gone')),
    };
    installBrowser({
      getRegistration: () => Promise.resolve(registration),
      ready: Promise.resolve(registration),
    });
    await expect(
      closeDesktopNotifications(roomTag('!abc:example.org')),
    ).resolves.toBeUndefined();

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      get() {
        throw new DOMException('', 'SecurityError');
      },
    });
    await expect(registerNotificationWorker()).resolves.toBeNull();
    await expect(notifyDesktop(ask)).resolves.toBeUndefined();
    await expect(closeDesktopNotifications()).resolves.toBeUndefined();
  });

  it('permission revoked', async () => {
    const postMessage = vi.fn();
    const { notification } = installBrowser({
      getRegistration: () => Promise.resolve({ active: { postMessage } }),
    });
    await notifyDesktop(ask);
    expect(postMessage).toHaveBeenCalledTimes(1);

    notification.permission = 'denied';
    await notifyDesktop(ask);

    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it('asks for permission only when requested', async () => {
    const postMessage = vi.fn();
    const { notification } = installBrowser(
      {
        register: () => Promise.resolve({ active: { postMessage } }),
        getRegistration: () => Promise.resolve({ active: { postMessage } }),
      },
      'default',
    );
    await registerNotificationWorker();
    await notifyDesktop(ask);
    expect(notification.requestPermission).not.toHaveBeenCalled();
    expect(postMessage).not.toHaveBeenCalled();

    await expect(requestDesktopPermission()).resolves.toBe('granted');
    expect(notification.requestPermission).toHaveBeenCalledTimes(1);
  });

  // On logout the page may unload before the lookup below settles; the worker
  // keeps running and closes them itself.
  it('close tells the worker at once', async () => {
    const controller = { postMessage: vi.fn() };
    const lookup = deferred<{ getNotifications: () => Promise<[]> }>();
    installBrowser({ controller, getRegistration: () => lookup.promise });

    const closed = closeDesktopNotifications();

    expect(controller.postMessage).toHaveBeenCalledTimes(1);
    expect(controller.postMessage).toHaveBeenCalledWith({
      type: 'waldur-chat-close',
    });
    lookup.resolve({ getNotifications: () => Promise.resolve([]) });
    await expect(closed).resolves.toBeUndefined();

    await closeDesktopNotifications(roomTag('!abc:example.org'));
    expect(controller.postMessage).toHaveBeenCalledTimes(1);
  });

  // The page that registered the worker stays uncontrolled until it reloads.
  it('close without a controlling worker still resolves', async () => {
    const roomNotification = { close: vi.fn() };
    installBrowser({
      controller: null,
      getRegistration: () =>
        Promise.resolve({
          getNotifications: () => Promise.resolve([roomNotification]),
        }),
    });

    await expect(closeDesktopNotifications()).resolves.toBeUndefined();
    expect(roomNotification.close).toHaveBeenCalledTimes(1);
  });

  it('close by tag', async () => {
    const roomNotification = { close: vi.fn() };
    const otherNotification = { close: vi.fn() };
    const getNotifications = vi.fn(({ tag }: { tag?: string }) =>
      Promise.resolve(
        tag ? [roomNotification] : [roomNotification, otherNotification],
      ),
    );
    installBrowser({
      getRegistration: () => Promise.resolve({ getNotifications }),
    });

    await closeDesktopNotifications(roomTag('!abc:example.org'));

    expect(getNotifications).toHaveBeenCalledWith({
      tag: 'room:!abc:example.org',
    });
    expect(roomNotification.close).toHaveBeenCalledTimes(1);
    expect(otherNotification.close).not.toHaveBeenCalled();

    await closeDesktopNotifications();

    expect(getNotifications).toHaveBeenLastCalledWith({});
    expect(otherNotification.close).toHaveBeenCalledTimes(1);
  });
});
