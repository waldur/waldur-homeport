import { FC, useState } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';

import {
  registerNotificationWorker,
  requestDesktopPermission,
} from './desktopNotifications';
import { syncPushSubscription } from './pushSubscription';

/** Where to allow notifications again, for the browser in use. */
export const getBlockedNotificationsHelp = (): string => {
  const agent = navigator.userAgent;
  if (/Firefox\//.test(agent)) {
    return translate(
      'Notifications are blocked for this site. To allow them, click the permissions icon in the address bar.',
    );
  }
  // Chromium browsers name Safari in their user agent too.
  if (/Safari\//.test(agent) && !/Chrome|Chromium|Edg\//.test(agent)) {
    return translate(
      'Notifications are blocked for this site. To allow them, open Safari Settings, then Websites, then Notifications.',
    );
  }
  return translate(
    'Notifications are blocked for this site. To allow them, click the icon at the start of the address bar and open Site settings.',
  );
};

/** The one place that shows the browser prompt: the notice and the dialog. */
export const DesktopPermissionButton: FC<{
  /** The user refused in the prompt this click opened. */
  onDenied?: () => void;
}> = ({ onDenied }) => {
  const [pending, setPending] = useState(false);

  const turnOn = async () => {
    // Asked before anything else, while the click still counts as the user's.
    const request = requestDesktopPermission();
    setPending(true);
    try {
      const permission = await request;
      // At once, so this tab counts and the first notification can post.
      if (permission === 'granted') {
        void registerNotificationWorker().then(syncPushSubscription);
      }
      if (permission === 'denied') onDenied?.();
    } finally {
      setPending(false);
    }
  };

  return (
    <BaseButton
      label={translate('Turn on')}
      onClick={turnOn}
      pending={pending}
      variant="primary"
    />
  );
};
