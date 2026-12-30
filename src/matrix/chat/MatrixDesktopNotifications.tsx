import { FunctionComponent, useEffect, useRef } from 'react';

import { useDrawer } from '@/drawer/actions';
import { openSupportDrawer } from '@/support/openSupportDrawer';
import { useUser } from '@/workspace/hooks';

import { useLocalScreenSharing } from './call/localScreenShare';
import { getShowMessageText } from './desktopNotificationPreferences';
import {
  closeDesktopNotifications,
  getDesktopPermission,
  installPingResponder,
  isDesktopNotificationSupported,
  registerNotificationWorker,
} from './desktopNotifications';
import {
  followPushRemovalInOtherTabs,
  syncPushSubscription,
} from './pushSubscription';
import { useMatrixClient } from './useMatrixClient';

/**
 * This tab's side of the notification worker (public/notification-sw.js):
 * it opens the room of a clicked notification, and closes a signed-out user's
 * and, once a screen share starts, any that may show message text.
 * MatrixAskToasts posts them. Renders nothing.
 */
export const MatrixDesktopNotifications: FunctionComponent = () => {
  const { userId } = useMatrixClient();
  const { openDrawer } = useDrawer();
  const sharing = useLocalScreenSharing();
  const userUuid = useUser()?.uuid;
  const registered = useRef<Promise<unknown>>(Promise.resolve());

  // In every tab, before any permission: the worker counts only the tabs that
  // answer its ping, and the permission may be granted in another tab.
  useEffect(() => {
    if (!isDesktopNotificationSupported()) return;
    installPingResponder();
    if (getDesktopPermission() === 'granted') {
      registered.current = registerNotificationWorker();
    }
  }, []);

  // Per Waldur sign-in rather than per load: an in-app logout removed the
  // subscription without a reload, and a signed-out page has no token to post
  // with. Not the Matrix session, which starts only with a room. Without the
  // permission it drops one left from before it was revoked.
  useEffect(() => {
    if (!userUuid || !isDesktopNotificationSupported()) return;
    void registered.current.then(syncPushSubscription);
  }, [userUuid]);

  // A sync here must not undo a logout in another tab of this browser.
  useEffect(() => {
    if (!isDesktopNotificationSupported()) return;
    return followPushRemovalInOtherTabs();
  }, []);

  useEffect(() => {
    if (!isDesktopNotificationSupported()) return;
    const { serviceWorker } = navigator;
    const openRoom = (event: MessageEvent) => {
      if (event.data?.type !== 'waldur-chat-open-room') return;
      openSupportDrawer(openDrawer, { defaultRoomUuid: event.data.roomUuid });
    };
    serviceWorker.addEventListener('message', openRoom);
    return () => serviceWorker.removeEventListener('message', openRoom);
  }, [openDrawer]);

  // After a logout or impersonation a click would open the previous user's
  // room. Not when this tab signs in: what the other tabs posted is the same
  // person's.
  useEffect(() => {
    if (!userId || !isDesktopNotificationSupported()) return;
    return () => {
      void closeDesktopNotifications();
    };
  }, [userId]);

  // New ones leave the text out while sharing; one posted before would stay in
  // the notification centre, or on screen with macOS's Alerts style.
  useEffect(() => {
    if (sharing && getShowMessageText() && isDesktopNotificationSupported()) {
      void closeDesktopNotifications();
    }
  }, [sharing]);

  return null;
};
