import { useSyncExternalStore } from 'react';
import {
  osNotificationsConfigRetrieve,
  osNotificationsSubscriptionsCreate,
  osNotificationsSubscriptionsUnsubscribe,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { ImpersonationStorage } from '@/core/StorageManager';
import { createTabChannel } from '@/core/tabChannel';
import { getErrorStatus } from '@/error/utils';

import { fromBase64 } from './attachmentCrypto';
import { getPushWhenClosed } from './desktopNotificationPreferences';
import {
  findRegistration,
  getDesktopPermission,
  isDesktopNotificationSupported,
} from './desktopNotifications';

const REMOVE_TIMEOUT_MS = 2000;
const LOOKUP_TIMEOUT_MS = 1000;
// The API client sets no request timeout, and ready never settles for a
// worker whose install failed: syncs run one at a time, so a hung one would
// hold back every later one, the preference being turned off included.
const READY_TIMEOUT_MS = 10_000;
const SYNC_TIMEOUT_MS = 15_000;

const within = <T>(promise: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
};

// Bumped as each sync is queued and by the logout removal. A sync checks it
// after each wait and stops once outrun: one in flight or still queued at
// logout must not post the signed-out user's row back or subscribe them
// afresh, and one that timed out must not subscribe after a later sync turned
// it off.
let epoch = 0;

/**
 * What the latest sync left: subscribed, failed (the browser refused to
 * subscribe, or the server the subscription or its config), or unavailable to
 * this sign-in (the server refuses it, as for an OIDC access token, or push is
 * off there). Null while unknown, or when nothing is wanted.
 */
type PushSyncOutcome = 'subscribed' | 'failed' | 'unavailable';

let outcome: PushSyncOutcome | null = null;

const outcomeListeners = new Set<() => void>();

const setOutcome = (next: PushSyncOutcome | null): void => {
  if (next === outcome) return;
  outcome = next;
  outcomeListeners.forEach((listener) => listener());
};

const subscribeOutcome = (listener: () => void) => {
  outcomeListeners.add(listener);
  return () => {
    outcomeListeners.delete(listener);
  };
};

export const getPushSyncOutcome = (): PushSyncOutcome | null => outcome;

/** Reactive accessor, so the settings dialog follows a sync it started. */
export const usePushSyncOutcome = (): PushSyncOutcome | null =>
  useSyncExternalStore(subscribeOutcome, getPushSyncOutcome);

// Fires before the removing tab's logout request: a sync another tab is
// running could otherwise subscribe and post with the token still valid. The
// session-end broadcast comes too late for that, and is sent on expiry too,
// which keeps the subscription.
const removalChannel = createTabChannel<'removed'>('waldur/chat/push-removed');

// Read again before each step that acts on them: another tab may have turned
// the preference off meanwhile, or the browser the permission.
const isWanted = (): boolean =>
  getDesktopPermission() === 'granted' && getPushWhenClosed();

export const isPushSupported = (): boolean =>
  isDesktopNotificationSupported() && 'PushManager' in window;

const isSwitchOn = (): boolean =>
  Boolean(ENV.plugins?.WALDUR_CORE?.PUSH_NOTIFICATIONS_ENABLED);

/** Whether this deployment and this browser can push at all. */
export const isPushOffered = (): boolean => isSwitchOn() && isPushSupported();

const sameKey = (
  current: ArrayBuffer | null | undefined,
  key: Uint8Array,
): boolean => {
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
};

// Settled separately: the browser's copy goes even when the server can't be
// told, and the other way round.
const drop = async (subscription: PushSubscription): Promise<void> => {
  const { endpoint } = subscription;
  await Promise.allSettled([
    subscription.unsubscribe(),
    osNotificationsSubscriptionsUnsubscribe({ body: { endpoint } }),
  ]);
};

const post = async (subscription: PushSubscription): Promise<void> => {
  const { keys } = subscription.toJSON();
  if (!keys?.p256dh || !keys?.auth) throw new Error('No subscription keys');
  await osNotificationsSubscriptionsCreate({
    body: {
      endpoint: subscription.endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
      user_agent: navigator.userAgent,
    },
  });
};

const sync = async (started: number): Promise<PushSyncOutcome | null> => {
  // Switched off, nothing is sent, and a subscription kept means turning it
  // back on needs no one to allow it again. The browser's subscription is the
  // staff member's own.
  if (!isPushOffered() || ImpersonationStorage.get()) return null;
  const outrun = () => epoch !== started;
  // Only looked up: registering is for the callers that hold the permission.
  const registration = await findRegistration();
  if (!registration || outrun()) return null;
  const existing = await registration.pushManager.getSubscription();
  if (outrun()) return null;
  if (!isWanted()) {
    if (existing) await drop(existing);
    return null;
  }
  const { data: config } = await osNotificationsConfigRetrieve();
  if (outrun()) return null;
  const key = config.enabled ? fromBase64(config.vapid_public_key, true) : null;
  // Switched off since the page loaded: kept, as above.
  if (!key) return 'unavailable';
  let subscription = existing;
  // A rotated key: the push services refuse what the server signs with the
  // new one for a subscription made with the old.
  if (
    subscription &&
    !sameKey(subscription.options.applicationServerKey, key)
  ) {
    await drop(subscription);
    subscription = null;
  }
  if (!subscription) {
    // Right after the first register() the worker is still installing, and
    // subscribe() refuses without an active one.
    const active = registration.active
      ? registration
      : await within(navigator.serviceWorker.ready, READY_TIMEOUT_MS);
    if (outrun() || !isWanted()) return null;
    subscription = await active.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    // A logout here or in another tab ran while this one was being made, and
    // found nothing to remove; a later sync makes its own when it wants one.
    if (outrun()) {
      await subscription.unsubscribe();
      return null;
    }
  }
  if (!isWanted()) {
    await drop(subscription);
    return null;
  }
  // On every load, though it exists: the POST moves a shared browser to
  // whoever signed in last.
  await post(subscription);
  return 'subscribed';
};

let pending: Promise<void> = Promise.resolve();

/**
 * Subscribes this browser when everything allows it, and drops its
 * subscription when the person no longer does (the permission or the
 * preference). Switched off for the deployment, it leaves the subscription
 * alone. Never asks for the permission and never rejects.
 */
export const syncPushSubscription = (): Promise<void> => {
  // One at a time: a sync still subscribing for the page load would otherwise
  // undo the preference being turned off meanwhile.
  // Taken now, not when it starts, so the latest call wins over the ones
  // queued before it, and a logout over all of them.
  const started = ++epoch;
  pending = pending.then(() =>
    within(sync(started), SYNC_TIMEOUT_MS)
      .catch((error): PushSyncOutcome =>
        getErrorStatus(error) === 403 ? 'unavailable' : 'failed',
      )
      .then((result) => {
        // A later sync or a logout has its own say.
        if (epoch === started) setOutcome(result);
      }),
  );
  return pending;
};

const currentSubscription = async (): Promise<PushSubscription | null> => {
  if (!isPushSupported()) return null;
  const registration = await findRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
};

// Tabs share the browser's subscription, and the other tabs unsubscribe it as
// soon as they hear of the logout: read the endpoint first, or the server
// never learns which one to delete.
const remove = async (): Promise<void> => {
  let subscription: PushSubscription | null = null;
  try {
    // Bounded on its own, so a stuck lookup still lets the other tabs stop
    // their syncs before the session goes.
    subscription = await within(currentSubscription(), LOOKUP_TIMEOUT_MS);
  } finally {
    removalChannel.post('removed');
  }
  if (subscription) await drop(subscription);
};

/** For logout: bounded, so it never holds the logout up. Never rejects. */
export const removePushSubscription = (): Promise<void> => {
  epoch++;
  setOutcome(null);
  return within(remove(), REMOVE_TIMEOUT_MS).catch(() => undefined);
};

const unsubscribeHere = async (): Promise<void> => {
  const subscription = await currentSubscription();
  await subscription?.unsubscribe();
};

/**
 * Stops this tab's syncs when another tab signs out, and unsubscribes one
 * they made meanwhile. Only in the browser: the signing-out tab sends the
 * DELETE, and this tab's token is going with it.
 */
export const followPushRemovalInOtherTabs = (): (() => void) =>
  removalChannel.subscribe(() => {
    epoch++;
    setOutcome(null);
    void within(unsubscribeHere(), REMOVE_TIMEOUT_MS).catch(() => undefined);
  });
