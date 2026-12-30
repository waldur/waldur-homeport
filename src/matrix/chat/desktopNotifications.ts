import { useSyncExternalStore } from 'react';

interface DesktopNotification {
  tag: string;
  title: string;
  body: string;
  silent: boolean;
  url: string;
  roomUuid: string;
  // Lets the worker keep a push for the same event from sounding again.
  eventId: string;
}

/**
 * A URL under the path the app was built for. Not the page's own URL: there
 * is no <base> element (the CSP refuses one), so a path resolved against
 * document.baseURI would nest under whatever page the tab is on.
 */
export const appUrl = (path = ''): string =>
  new URL(`${import.meta.env.BASE_URL}${path}`, window.location.origin).href;

/** One notification per room: a later ask for the same room replaces it. */
export const roomTag = (roomId: string): string => `room:${roomId}`;

// Set when register() is refused, e.g. in a Firefox private window: the
// permission can still be granted there, but nothing can ever show.
let workerRefused = false;

// Notification.permission has no change event, so the prompt's answer and a
// refused worker are passed on from here. A change in the browser's site
// settings shows on the next render.
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const subscribeDesktopPermission = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const isDesktopNotificationSupported = (): boolean =>
  !workerRefused &&
  'serviceWorker' in navigator &&
  'Notification' in window &&
  'ServiceWorkerRegistration' in window &&
  'showNotification' in ServiceWorkerRegistration.prototype;

export const getDesktopPermission = ():
  NotificationPermission | 'unsupported' =>
  isDesktopNotificationSupported() ? Notification.permission : 'unsupported';

// The worker pings every same-origin window, and only a homeport tab answers
// (public/notification-sw.js), so admin, API and docs windows don't count.
const answerPing = (event: MessageEvent) => {
  if (event.data?.type !== 'waldur-chat-ping') return;
  event.ports[0]?.postMessage({
    visible: document.visibilityState === 'visible',
  });
};

/**
 * Makes this tab count as a Waldur tab for the worker. It needs neither the
 * permission nor this tab's registration, so every tab installs it at startup:
 * one opened before another tab got the permission counts too.
 */
export const installPingResponder = (): void => {
  if (!isDesktopNotificationSupported()) return;
  // The same listener is added only once, however often this runs.
  navigator.serviceWorker.addEventListener('message', answerPing);
};

/**
 * Resolves `null` where registration is refused, e.g. Firefox private windows,
 * and from then on this page treats desktop notifications as unsupported.
 */
export const registerNotificationWorker =
  async (): Promise<ServiceWorkerRegistration | null> => {
    if (!isDesktopNotificationSupported()) return null;
    try {
      installPingResponder();
      return await navigator.serviceWorker.register(
        appUrl('notification-sw.js'),
        { scope: import.meta.env.BASE_URL },
      );
    } catch {
      workerRefused = true;
      notify();
      return null;
    }
  };

/** Forget a refused worker, as a reload does. Primarily used by tests. */
export const resetDesktopNotificationSupport = (): void => {
  workerRefused = false;
  notify();
};

/** Shows the browser prompt, so call it only from a click handler. */
export const requestDesktopPermission =
  async (): Promise<NotificationPermission> => {
    if (!isDesktopNotificationSupported()) return 'denied';
    try {
      return await Notification.requestPermission();
    } catch {
      // Never rejects: it runs from a click handler.
      return Notification.permission;
    } finally {
      notify();
    }
  };

/**
 * Reactive accessor, so the notice goes away when the dialog gets the
 * permission, and the notice, menu entry and dialog when the worker is refused.
 */
export const useDesktopPermission = (): ReturnType<
  typeof getDesktopPermission
> => useSyncExternalStore(subscribeDesktopPermission, getDesktopPermission);

// Looked up rather than awaited through ready, which never settles when
// nothing is registered (register refused, or a 404 for the worker script).
export const findRegistration =
  async (): Promise<ServiceWorkerRegistration | null> =>
    isDesktopNotificationSupported()
      ? ((await navigator.serviceWorker.getRegistration()) ?? null)
      : null;

export const notifyDesktop = async (
  notification: DesktopNotification,
): Promise<void> => {
  try {
    // Read every time: the permission can be revoked in browser settings
    // while the app is open.
    if (getDesktopPermission() !== 'granted') return;
    const registration = await findRegistration();
    if (!registration) return;
    // Right after the first register() the worker is still installing and
    // registration.active is null; ready settles once it is active.
    const worker =
      registration.active ?? (await navigator.serviceWorker.ready).active;
    worker?.postMessage({ type: 'waldur-chat-notify', ...notification });
  } catch {
    // Never rejects: callers fire and forget.
  }
};

export const closeDesktopNotifications = async (
  tag?: string,
): Promise<void> => {
  try {
    // Before the first await, so it is sent even when a logout redirect
    // unloads the page before the lookup below settles: the worker keeps
    // running and closes them itself. A page is uncontrolled until the worker
    // has activated and claimed it, hence the lookup as well.
    if (!tag) {
      navigator.serviceWorker?.controller?.postMessage({
        type: 'waldur-chat-close',
      });
    }
    const registration = await findRegistration();
    if (!registration) return;
    const notifications = await registration.getNotifications(
      tag ? { tag } : {},
    );
    notifications.forEach((notification) => notification.close());
  } catch {
    // Never rejects: callers fire and forget, e.g. on logout.
  }
};
