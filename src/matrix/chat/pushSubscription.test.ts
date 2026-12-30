import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  osNotificationsConfigRetrieve,
  osNotificationsSubscriptionsCreate,
  osNotificationsSubscriptionsUnsubscribe,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { ImpersonationStorage } from '@/core/StorageManager';
import store from '@/store/store';
import { FakeBroadcastChannel } from '@/test/broadcastChannel';
import { setCurrentUser } from '@/workspace/actions';

import {
  resetDesktopNotificationPreferences,
  setPushWhenClosed,
} from './desktopNotificationPreferences';
import {
  followPushRemovalInOtherTabs,
  getPushSyncOutcome,
  isPushSupported,
  removePushSubscription,
  syncPushSubscription,
} from './pushSubscription';

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const KEY = Uint8Array.from({ length: 65 }, (_, i) => i + 1);
const ROTATED_KEY = Uint8Array.from({ length: 65 }, (_, i) => 100 + i);

const makeSubscription = (endpoint: string, key: Uint8Array) => ({
  endpoint,
  options: { applicationServerKey: key.slice().buffer },
  toJSON: () => ({
    endpoint,
    keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
  }),
  unsubscribe: vi.fn(() => Promise.resolve(true)),
});

type FakeSubscription = ReturnType<typeof makeSubscription>;

const installBrowser = ({
  permission = 'granted' as NotificationPermission,
  existing = null as FakeSubscription | null,
  push = true,
} = {}) => {
  vi.stubGlobal('Notification', { permission });
  vi.stubGlobal(
    'ServiceWorkerRegistration',
    class {
      showNotification() {
        return Promise.resolve();
      }
    },
  );
  if (push) vi.stubGlobal('PushManager', class {});
  const created = makeSubscription('https://push.example/new', KEY);
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(existing)),
    subscribe: vi.fn(() => Promise.resolve(created)),
  };
  const registration = { active: {}, pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: vi.fn(() => Promise.resolve(registration)),
      ready: Promise.resolve(registration),
    },
  });
  return { pushManager, created, registration };
};

const setSwitch = (on: boolean) => {
  ENV.plugins.WALDUR_CORE.PUSH_NOTIFICATIONS_ENABLED = on;
};

const serveConfig = (key: Uint8Array | null = KEY, enabled = true) =>
  vi.mocked(osNotificationsConfigRetrieve).mockResolvedValue({
    data: { enabled, vapid_public_key: key && toBase64Url(key) },
  } as Awaited<ReturnType<typeof osNotificationsConfigRetrieve>>);

const REMOVAL_CHANNEL = 'waldur/chat/push-removed';

// Resolved by the test, to act while the sync waits on it.
const held = <T>() => {
  let release: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

const configResponse = (key: Uint8Array = KEY) =>
  ({
    data: { enabled: true, vapid_public_key: toBase64Url(key) },
  }) as Awaited<ReturnType<typeof osNotificationsConfigRetrieve>>;

describe('pushSubscription', () => {
  beforeEach(() => {
    setSwitch(true);
    serveConfig();
    vi.mocked(osNotificationsSubscriptionsCreate).mockResolvedValue(
      {} as Awaited<ReturnType<typeof osNotificationsSubscriptionsCreate>>,
    );
    vi.mocked(osNotificationsSubscriptionsUnsubscribe).mockResolvedValue(
      {} as Awaited<ReturnType<typeof osNotificationsSubscriptionsUnsubscribe>>,
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    delete ENV.plugins.WALDUR_CORE.PUSH_NOTIFICATIONS_ENABLED;
    ImpersonationStorage.remove();
    localStorage.clear();
    store.dispatch(setCurrentUser(null));
    resetDesktopNotificationPreferences();
  });

  it('needs PushManager', () => {
    installBrowser({ push: false });
    expect(isPushSupported()).toBe(false);
    installBrowser();
    expect(isPushSupported()).toBe(true);
  });

  // Turning it back on then needs no one to allow it again.
  it('switch off: no SDK call, keeps the browser subscription', async () => {
    setSwitch(false);
    const existing = makeSubscription('https://push.example/old', KEY);
    const { pushManager } = installBrowser({ existing });

    await syncPushSubscription();

    expect(osNotificationsConfigRetrieve).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsUnsubscribe).not.toHaveBeenCalled();
    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('switched off since the page loaded: keeps the browser subscription', async () => {
    serveConfig(null, false);
    const existing = makeSubscription('https://push.example/old', KEY);
    const { pushManager } = installBrowser({ existing });

    await syncPushSubscription();

    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsUnsubscribe).not.toHaveBeenCalled();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
  });

  // Checked before the config request, which says nothing about them.
  it('pushWhenClosed off unsubscribes while switched off on the server', async () => {
    serveConfig(null, false);
    setPushWhenClosed(false);
    const existing = makeSubscription('https://push.example/old', KEY);
    installBrowser({ existing });

    await syncPushSubscription();

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
      body: { endpoint: 'https://push.example/old' },
    });
  });

  // A shared browser: one user turning it off must not keep it off for the
  // next, and the sync after a sign-in reads whoever signed in.
  it("reads the signed-in user's preference", async () => {
    const signIn = (uuid: string) =>
      store.dispatch(setCurrentUser({ uuid } as any));
    signIn('user-a');
    setPushWhenClosed(false);
    signIn('user-b');
    const { pushManager, created } = installBrowser();

    await syncPushSubscription();
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);

    signIn('user-a');
    pushManager.getSubscription.mockResolvedValue(created);
    await syncPushSubscription();
    expect(created.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('granted and on: subscribes with the key and posts it', async () => {
    const { pushManager } = installBrowser();

    await syncPushSubscription();

    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    const [options] = pushManager.subscribe.mock.calls[0] as unknown as [
      PushSubscriptionOptionsInit,
    ];
    expect(options.userVisibleOnly).toBe(true);
    expect(Array.from(options.applicationServerKey as Uint8Array)).toEqual(
      Array.from(KEY),
    );
    expect(osNotificationsSubscriptionsCreate).toHaveBeenCalledWith({
      body: {
        endpoint: 'https://push.example/new',
        keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
        user_agent: navigator.userAgent,
      },
    });
  });

  // On every load: it is idempotent, and moves a shared browser to whoever
  // signed in last.
  it('re-posts an existing subscription with the current key', async () => {
    const existing = makeSubscription('https://push.example/old', KEY);
    const { pushManager } = installBrowser({ existing });

    await syncPushSubscription();

    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ endpoint: 'https://push.example/old' }),
      }),
    );
  });

  it('key rotated: unsubscribes, subscribes again and posts', async () => {
    const existing = makeSubscription('https://push.example/old', ROTATED_KEY);
    const { pushManager } = installBrowser({ existing });

    await syncPushSubscription();

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
      body: { endpoint: 'https://push.example/old' },
    });
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ endpoint: 'https://push.example/new' }),
      }),
    );
  });

  // Right after the first register() the worker is still installing, and
  // subscribe() refuses without an active one.
  it('waits for the worker to be active before subscribing', async () => {
    const { pushManager } = installBrowser();
    const installing = {
      active: null,
      pushManager: {
        getSubscription: vi.fn(() => Promise.resolve(null)),
        subscribe: vi.fn(() => Promise.reject(new Error('no active worker'))),
      },
    };
    vi.mocked(navigator.serviceWorker.getRegistration).mockResolvedValue(
      installing as unknown as ServiceWorkerRegistration,
    );

    await syncPushSubscription();

    expect(installing.pushManager.subscribe).not.toHaveBeenCalled();
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsCreate).toHaveBeenCalledTimes(1);
  });

  it('test_revoked_permission_deletes_stale_subscription', async () => {
    const existing = makeSubscription('https://push.example/old', KEY);
    const { pushManager } = installBrowser({ permission: 'denied', existing });

    await syncPushSubscription();

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
      body: { endpoint: 'https://push.example/old' },
    });
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
  });

  it('never asks for permission', async () => {
    const { pushManager } = installBrowser({ permission: 'default' });
    const requestPermission = vi.fn();
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });

    await syncPushSubscription();

    expect(requestPermission).not.toHaveBeenCalled();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('pushWhenClosed off: unsubscribes and deletes', async () => {
    setPushWhenClosed(false);
    const existing = makeSubscription('https://push.example/old', KEY);
    const { pushManager } = installBrowser({ existing });

    await syncPushSubscription();

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
      body: { endpoint: 'https://push.example/old' },
    });
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
  });

  it('an SDK failure does not reject', async () => {
    installBrowser();
    vi.mocked(osNotificationsSubscriptionsCreate).mockRejectedValue(
      new Error('500'),
    );
    await expect(syncPushSubscription()).resolves.toBeUndefined();

    vi.mocked(osNotificationsConfigRetrieve).mockRejectedValue(
      new Error('offline'),
    );
    await expect(syncPushSubscription()).resolves.toBeUndefined();
  });

  // The settings dialog says so when the person wants push and has none.
  describe('outcome', () => {
    it('is subscribed once the server has the subscription', async () => {
      installBrowser();
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('subscribed');
    });

    it('failed when the browser refuses to subscribe', async () => {
      const { pushManager } = installBrowser();
      pushManager.subscribe.mockRejectedValue(
        new DOMException('', 'AbortError'),
      );
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('failed');
    });

    it('failed when the server refuses the subscription', async () => {
      installBrowser();
      vi.mocked(osNotificationsSubscriptionsCreate).mockRejectedValue({
        status: 400,
        response: { status: 400 },
      });
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('failed');
    });

    it('failed when the config request fails', async () => {
      installBrowser();
      vi.mocked(osNotificationsConfigRetrieve).mockRejectedValue(
        new Error('offline'),
      );
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('failed');
    });

    // OIDC access-token sessions, and any other sign-in the server counts
    // as acting for the user.
    it('unavailable when the server refuses this sign-in', async () => {
      installBrowser();
      vi.mocked(osNotificationsConfigRetrieve).mockRejectedValue({
        status: 403,
        response: { status: 403 },
      });
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('unavailable');
    });

    it('unavailable when switched off since the page loaded', async () => {
      serveConfig(null, false);
      installBrowser();
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('unavailable');
    });

    it('unknown when the person turned it off', async () => {
      const { pushManager } = installBrowser();
      pushManager.subscribe.mockRejectedValueOnce(new Error('AbortError'));
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBe('failed');

      setPushWhenClosed(false);
      await syncPushSubscription();
      expect(getPushSyncOutcome()).toBeNull();
    });

    it('unknown after logout', async () => {
      installBrowser();
      await syncPushSubscription();
      await removePushSubscription();
      expect(getPushSyncOutcome()).toBeNull();
    });
  });

  // Another tab may turn it off while this one waits on the network.
  it('turned off during the config request: never subscribes', async () => {
    const { pushManager } = installBrowser();
    const config =
      held<Awaited<ReturnType<typeof osNotificationsConfigRetrieve>>>();
    vi.mocked(osNotificationsConfigRetrieve).mockReturnValue(
      config.promise as ReturnType<typeof osNotificationsConfigRetrieve>,
    );
    const inFlight = syncPushSubscription();
    await vi.waitFor(() =>
      expect(osNotificationsConfigRetrieve).toHaveBeenCalledTimes(1),
    );

    setPushWhenClosed(false);
    config.release(configResponse());
    await inFlight;

    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
  });

  it('turned off while subscribing: drops it instead of posting', async () => {
    const { pushManager, created } = installBrowser();
    const subscribed = held<typeof created>();
    pushManager.subscribe.mockReturnValue(subscribed.promise);
    const inFlight = syncPushSubscription();
    await vi.waitFor(() => expect(pushManager.subscribe).toHaveBeenCalled());

    setPushWhenClosed(false);
    subscribed.release(created);
    await inFlight;

    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
    expect(created.unsubscribe).toHaveBeenCalledTimes(1);
  });

  describe('a logout in another tab', () => {
    let stopFollowing: () => void;
    let otherTab: FakeBroadcastChannel;

    beforeEach(() => {
      vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
      stopFollowing = followPushRemovalInOtherTabs();
      otherTab = new FakeBroadcastChannel(REMOVAL_CHANNEL);
    });

    afterEach(() => {
      stopFollowing();
      otherTab.close();
    });

    it('stops a sync in flight here from subscribing', async () => {
      const { pushManager } = installBrowser();
      const config =
        held<Awaited<ReturnType<typeof osNotificationsConfigRetrieve>>>();
      vi.mocked(osNotificationsConfigRetrieve).mockReturnValue(
        config.promise as ReturnType<typeof osNotificationsConfigRetrieve>,
      );
      const inFlight = syncPushSubscription();
      await vi.waitFor(() =>
        expect(osNotificationsConfigRetrieve).toHaveBeenCalledTimes(1),
      );

      otherTab.postMessage('removed');
      config.release(configResponse());
      await inFlight;

      expect(pushManager.subscribe).not.toHaveBeenCalled();
      expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
    });

    // That tab sends the DELETE; this one may have subscribed meanwhile.
    it('unsubscribes this browser without a DELETE', async () => {
      const existing = makeSubscription('https://push.example/old', KEY);
      installBrowser({ existing });

      otherTab.postMessage('removed');

      await vi.waitFor(() =>
        expect(existing.unsubscribe).toHaveBeenCalledTimes(1),
      );
      expect(osNotificationsSubscriptionsUnsubscribe).not.toHaveBeenCalled();
    });

    // Tabs share one browser subscription: the other tab may drop it before
    // this one has read it, and the server must still be told.
    it('still deletes when another tab unsubscribes first', async () => {
      const existing = makeSubscription('https://push.example/old', KEY);
      const { pushManager } = installBrowser({ existing });
      otherTab.onmessage = () => {
        pushManager.getSubscription.mockResolvedValue(null);
      };

      await removePushSubscription();

      expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
        body: { endpoint: 'https://push.example/old' },
      });
    });

    it('is announced even when the subscription lookup hangs', async () => {
      vi.useFakeTimers();
      const heard = vi.fn();
      otherTab.onmessage = heard;
      installBrowser();
      vi.mocked(navigator.serviceWorker.getRegistration).mockReturnValue(
        new Promise(() => undefined),
      );

      void removePushSubscription();
      await vi.advanceTimersByTimeAsync(1000);

      expect(heard).toHaveBeenCalledTimes(1);
    });

    it('drops a subscription made here while it lands', async () => {
      const { pushManager, created } = installBrowser();
      serveConfig();
      const subscribing = held<typeof created>();
      pushManager.subscribe.mockReturnValue(subscribing.promise);
      const inFlight = syncPushSubscription();
      await vi.waitFor(() => expect(pushManager.subscribe).toHaveBeenCalled());

      otherTab.postMessage('removed');
      subscribing.release(created);
      await inFlight;

      expect(created.unsubscribe).toHaveBeenCalledTimes(1);
      expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
    });

    it('is announced by removePushSubscription', async () => {
      const heard = vi.fn();
      otherTab.onmessage = heard;
      installBrowser();

      await removePushSubscription();

      expect(heard).toHaveBeenCalledTimes(1);
    });
  });

  it('a later sync still runs after a failed one', async () => {
    const { pushManager } = installBrowser();
    pushManager.subscribe.mockRejectedValueOnce(new Error('AbortError'));
    await syncPushSubscription();

    await syncPushSubscription();

    expect(osNotificationsSubscriptionsCreate).toHaveBeenCalledTimes(1);
  });

  // The browser's subscription is the staff member's own, not the
  // impersonated user's.
  it('leaves the subscription alone while impersonating', async () => {
    ImpersonationStorage.set('impersonated-uuid');
    const existing = makeSubscription('https://push.example/old', ROTATED_KEY);
    const { pushManager } = installBrowser({ existing });
    await syncPushSubscription();

    setPushWhenClosed(false);
    await syncPushSubscription();

    expect(osNotificationsConfigRetrieve).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsUnsubscribe).not.toHaveBeenCalled();
    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  // Otherwise it would post the signed-out user's row back after logout.
  it('a sync still in flight at logout never subscribes or posts', async () => {
    const { pushManager } = installBrowser();
    let serve: (value: unknown) => void = () => undefined;
    vi.mocked(osNotificationsConfigRetrieve).mockReturnValue(
      new Promise((resolve) => {
        serve = resolve;
      }) as ReturnType<typeof osNotificationsConfigRetrieve>,
    );
    const inFlight = syncPushSubscription();
    await vi.waitFor(() =>
      expect(osNotificationsConfigRetrieve).toHaveBeenCalledTimes(1),
    );

    await removePushSubscription();
    serve({ data: { enabled: true, vapid_public_key: toBase64Url(KEY) } });
    await inFlight;

    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
  });

  // Queued behind a slow one, as from the dialog's switch: it must not start
  // after logout and subscribe the signed-out user afresh.
  it('a sync queued at logout never subscribes or posts', async () => {
    const { pushManager } = installBrowser();
    let serve: (value: unknown) => void = () => undefined;
    vi.mocked(osNotificationsConfigRetrieve).mockReturnValue(
      new Promise((resolve) => {
        serve = resolve;
      }) as ReturnType<typeof osNotificationsConfigRetrieve>,
    );
    const inFlight = syncPushSubscription();
    await vi.waitFor(() =>
      expect(osNotificationsConfigRetrieve).toHaveBeenCalledTimes(1),
    );
    const queued = syncPushSubscription();

    await removePushSubscription();
    serve({ data: { enabled: true, vapid_public_key: toBase64Url(KEY) } });
    await Promise.all([inFlight, queued]);

    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(osNotificationsSubscriptionsCreate).not.toHaveBeenCalled();
  });

  // A first-grant worker whose install failed never becomes active, so ready
  // never settles. Turning the preference off must still get through.
  it('a worker that never activates does not stall later syncs', async () => {
    vi.useFakeTimers();
    const existing = makeSubscription('https://push.example/old', KEY);
    const { registration } = installBrowser();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(() =>
          Promise.resolve({ ...registration, active: null }),
        ),
        ready: new Promise(() => undefined),
      },
    });
    void syncPushSubscription();
    // Let it reach the wait for the worker.
    await vi.advanceTimersByTimeAsync(0);

    registration.pushManager.getSubscription.mockResolvedValue(existing);
    vi.mocked(navigator.serviceWorker.getRegistration).mockResolvedValue(
      registration as unknown as ServiceWorkerRegistration,
    );
    setPushWhenClosed(false);
    const toggled = syncPushSubscription();
    await vi.advanceTimersByTimeAsync(60_000);
    await toggled;

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
      body: { endpoint: 'https://push.example/old' },
    });
  });

  // The API client sets no request timeout.
  it('a hung config request does not stall later syncs', async () => {
    vi.useFakeTimers();
    const existing = makeSubscription('https://push.example/old', KEY);
    installBrowser({ existing });
    vi.mocked(osNotificationsConfigRetrieve).mockReturnValue(
      new Promise(() => undefined) as ReturnType<
        typeof osNotificationsConfigRetrieve
      >,
    );
    void syncPushSubscription();
    await vi.advanceTimersByTimeAsync(0);
    expect(osNotificationsConfigRetrieve).toHaveBeenCalledTimes(1);

    setPushWhenClosed(false);
    const toggled = syncPushSubscription();
    await vi.advanceTimersByTimeAsync(60_000);
    await toggled;

    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledTimes(1);
  });

  describe('removePushSubscription', () => {
    it('unsubscribes and deletes', async () => {
      const existing = makeSubscription('https://push.example/old', KEY);
      installBrowser({ existing });

      await removePushSubscription();

      expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
      expect(osNotificationsSubscriptionsUnsubscribe).toHaveBeenCalledWith({
        body: { endpoint: 'https://push.example/old' },
      });
    });

    // The browser's copy goes even when the server can't be told.
    it('unsubscribes when the delete fails', async () => {
      const existing = makeSubscription('https://push.example/old', KEY);
      installBrowser({ existing });
      vi.mocked(osNotificationsSubscriptionsUnsubscribe).mockRejectedValue(
        new Error('500'),
      );

      await expect(removePushSubscription()).resolves.toBeUndefined();
      expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    });

    it('does nothing without a subscription', async () => {
      installBrowser();
      await removePushSubscription();
      expect(osNotificationsSubscriptionsUnsubscribe).not.toHaveBeenCalled();
    });

    it('resolves within 2 s when the network hangs', async () => {
      vi.useFakeTimers();
      const existing = makeSubscription('https://push.example/old', KEY);
      installBrowser({ existing });
      vi.mocked(osNotificationsSubscriptionsUnsubscribe).mockReturnValue(
        new Promise(() => undefined) as ReturnType<
          typeof osNotificationsSubscriptionsUnsubscribe
        >,
      );
      let settled = false;
      void removePushSubscription().then(() => {
        settled = true;
      });

      await vi.advanceTimersByTimeAsync(1999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
    });
  });
});
