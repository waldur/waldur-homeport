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
      return self.registration.showNotification(message.title, {
        tag: message.tag,
        body: message.body,
        silent: message.silent,
        data: { url: message.url, roomUuid: message.roomUuid },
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
