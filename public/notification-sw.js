// Notification-only service worker for chat (src/matrix/chat/desktopNotifications.ts).
//
// Served from public/ as-is and registered at the app's base path. It has no
// fetch handler and caches nothing, so it never sits between the app and the
// network; it exists because OS notifications have to go through
// ServiceWorkerRegistration.showNotification (new Notification() throws on
// Android Chrome and is missing on iOS outside a Home Screen app).

// A new version takes over at once instead of waiting until every tab in the
// scope has closed, which with a pinned tab could be weeks. Nothing is lost in
// the switch: the worker keeps no state between events, the notifications
// belong to the registration, not to a worker version, so the new one closes
// the old one's, and pages post to registration.active and the controller,
// which both move to the new worker. Claiming also puts the page that
// registered the worker under its control, so its logout close reaches it.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
);

// Short enough that a click still has its window-interaction allowance for
// focus() and openWindow() once the replies are in.
const PING_TIMEOUT_MS = 300;

const ping = (client) =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    const done = (reply) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(reply);
    };
    const timer = setTimeout(() => done(null), PING_TIMEOUT_MS);
    channel.port1.onmessage = (event) =>
      done({ client, visible: Boolean(event.data && event.data.visible) });
    client.postMessage({ type: 'waldur-chat-ping' }, [channel.port2]);
  });

// The same origin also serves the API, Django admin, docs, Keycloak and the
// micro-apps, and with an empty ASSET_PATH the scope can't tell them apart.
// Only homeport tabs answer the ping, so only they count as Waldur tabs to stay
// quiet for or to focus. Uncontrolled windows are included because a page is
// uncontrolled until the worker has activated and claimed it. matchAll
// lists the most recently focused window first, and the replies keep its order.
const waldurTabs = () =>
  self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clients) => Promise.all(clients.map(ping)))
    .then((replies) => replies.filter(Boolean));

// A push for an ask follows a hidden tab's notification for it within seconds,
// and must not sound a second time, not even after the first was dismissed.
// The worker may be stopped in between, so the event ids go to IndexedDB.
const SHOWN_DB = 'waldur-notification-worker';
const SHOWN_STORE = 'shown';
// Leaves room for a slow push service; a push later than this sounds again.
const SHOWN_TTL_MS = 10 * 60 * 1000;

// For the lookups a push waits on before it shows: a push left waiting shows
// nothing. Older WebKit builds have left indexedDB.open pending in a worker,
// with no success, error or blocked event.
const STEP_TIMEOUT_MS = 300;

// The answer, or `fallback` once the step fails or runs out of time.
const settle = (promise, fallback, ms) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ])
    .catch(() => fallback)
    .finally(() => clearTimeout(timer));
};

const openShown = () =>
  new Promise((resolve, reject) => {
    // Throws where there is none, as in some private windows.
    const request = self.indexedDB.open(SHOWN_DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(SHOWN_STORE, { keyPath: 'eventId' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });

const withShown = (mode, use) =>
  openShown().then((db) =>
    new Promise((resolve, reject) => {
      const transaction = db.transaction(SHOWN_STORE, mode);
      const result = use(transaction.objectStore(SHOWN_STORE));
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    }).finally(() => db.close()),
  );

// Best effort: without storage a push may sound again, which beats not
// showing the notification at all.
const rememberShown = (eventId) =>
  settle(
    withShown('readwrite', (store) => {
      const now = Date.now();
      store.put({ eventId, shownAt: now });
      // Pruned on write: nothing in a worker runs on a schedule.
      const rows = store.getAll();
      rows.onsuccess = () =>
        rows.result
          .filter((row) => now - row.shownAt > SHOWN_TTL_MS)
          .forEach((row) => store.delete(row.eventId));
    }),
    undefined,
    STEP_TIMEOUT_MS,
  );

const wasShown = (eventId) =>
  settle(
    withShown('readonly', (store) => {
      const request = store.get(eventId);
      return new Promise((resolve) => {
        request.onsuccess = () => resolve(request.result);
      });
    })
      // Checked here too, so the answer doesn't wait on a later write's prune.
      .then((row) => Boolean(row) && Date.now() - row.shownAt <= SHOWN_TTL_MS),
    false,
    STEP_TIMEOUT_MS,
  );

// Sent by the page on logout or a user change. The page's own close may not
// settle before a logout redirect unloads it; this one runs on regardless.
const closeNotifications = (tag) =>
  self.registration
    .getNotifications(tag ? { tag } : {})
    .then((notifications) =>
      notifications.forEach((notification) => notification.close()),
    );

self.addEventListener('message', (event) => {
  const message = event.data;
  if (!message) return;
  if (message.type === 'waldur-chat-close') {
    event.waitUntil(closeNotifications(message.tag));
    return;
  }
  if (message.type !== 'waldur-chat-notify') return;
  event.waitUntil(
    waldurTabs().then((tabs) => {
      // Every open tab sends the same ask. A visible tab shows its in-page
      // toast instead, and the shared tag folds the hidden tabs' copies into
      // one notification.
      if (tabs.some((tab) => tab.visible)) return;
      return self.registration
        .showNotification(message.title, {
          tag: message.tag,
          body: message.body,
          silent: message.silent,
          data: {
            url: message.url,
            roomUuid: message.roomUuid,
            // So a push for this ask can tell it from an older one.
            eventId: message.eventId,
          },
        })
        .then(() => {
          // A tab loaded before this worker's update sends none.
          if (message.eventId) return rememberShown(message.eventId);
        });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};
  notification.close();
  event.waitUntil(
    waldurTabs().then((tabs) => {
      const tab = tabs[0];
      if (!tab) {
        if (!data.url) return;
        // Any script on this origin can show a notification through the
        // registration, so a click never leads off the portal.
        const scope = self.registration.scope;
        const url =
          typeof data.url === 'string' && data.url.startsWith(scope)
            ? data.url
            : scope;
        return self.clients.openWindow(url);
      }
      tab.client.postMessage({
        type: 'waldur-chat-open-room',
        roomUuid: data.roomUuid,
      });
      return tab.client.focus();
    }),
  );
});

const nonEmpty = (value) => typeof value === 'string' && value !== '';

const asObject = (value) => (value && typeof value === 'object' ? value : {});

const readPayload = (event) => {
  try {
    return event.data ? event.data.json() : null;
  } catch {
    return null;
  }
};

// Mastermind's declarative Web Push payload, or a generic notification when it
// doesn't parse: the browser may revoke a subscription whose push shows nothing.
const parsePush = (payload) => {
  const notification = asObject(asObject(payload).notification);
  const waldur = asObject(asObject(payload).waldur);
  const url = nonEmpty(notification.navigate)
    ? notification.navigate
    : self.registration.scope;
  const eventId = nonEmpty(waldur.event_id) ? waldur.event_id : undefined;
  if (
    waldur.v !== 1 ||
    !nonEmpty(notification.title) ||
    !nonEmpty(notification.tag)
  ) {
    return {
      title: nonEmpty(notification.title)
        ? notification.title
        : new URL(self.registration.scope).host,
      tag: 'waldur-generic',
      body: '',
      silent: notification.silent !== false,
      data: { url },
    };
  }
  return {
    title: notification.title,
    tag: notification.tag,
    body: typeof notification.body === 'string' ? notification.body : '',
    silent: notification.silent === true,
    data: { url, roomUuid: waldur.room_uuid, eventId },
    eventId,
    exp: typeof waldur.exp === 'number' ? waldur.exp : undefined,
  };
};

const mergeData = (shown, pushed) => {
  const merged = { ...pushed };
  Object.entries(asObject(shown)).forEach(([key, value]) => {
    if (value !== undefined && value !== null) merged[key] = value;
  });
  return merged;
};

const showPush = (push) =>
  Promise.all([
    // Any of these failing must not cost the notification.
    waldurTabs().catch(() => []),
    push.eventId ? wasShown(push.eventId) : false,
    settle(
      self.registration.getNotifications({ tag: push.tag }),
      [],
      STEP_TIMEOUT_MS,
    ),
  ]).then(([tabs, shownBefore, [showing]]) => {
    const expired = push.exp !== undefined && push.exp * 1000 < Date.now();
    // Every push has to show something, so where the person has already been
    // alerted it shows without a sound. A visible tab's toast is the alert.
    const quiet =
      push.silent || tabs.some((tab) => tab.visible) || shownBefore || expired;
    // The same ask, shown by a hidden tab: keep that one, which may carry the
    // message text a push never does. An older ask in the room is replaced.
    const same =
      showing &&
      push.eventId !== undefined &&
      asObject(showing.data).eventId === push.eventId;
    if (same) {
      return self.registration
        .showNotification(showing.title, {
          tag: push.tag,
          body: showing.body,
          silent: true,
          renotify: false,
          data: mergeData(showing.data, push.data),
        })
        .then(() => rememberShown(push.eventId));
    }
    return self.registration
      .showNotification(push.title, {
        tag: push.tag,
        body: push.body,
        silent: quiet,
        // Without it a same-tag replacement shows without alerting at all.
        renotify: Boolean(showing) && !quiet,
        data: push.data,
      })
      .then(() => {
        if (push.eventId) return rememberShown(push.eventId);
      });
  });

// Whatever went wrong, the push still shows something. Started inside a
// promise, so a step that throws before returning one is caught too.
const showAnyPush = (event) =>
  Promise.resolve()
    .then(() => showPush(parsePush(readPayload(event))))
    .catch(() => {
      const generic = parsePush(null);
      return self.registration.showNotification(generic.title, {
        tag: generic.tag,
        body: generic.body,
        silent: generic.silent,
        data: generic.data,
      });
    });

self.addEventListener('push', (event) => {
  event.waitUntil(showAnyPush(event));
});

self.addEventListener('pushsubscriptionchange', () => {
  // The worker can't authenticate to the API. The next app load re-posts the
  // browser's current subscription.
});
