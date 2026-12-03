import { FC } from 'react';

import { cn, Switch } from 'waldur-ui';

import { translate } from '@/i18n';

import {
  setShowMessageText,
  useDesktopNotificationPreferences,
} from './desktopNotificationPreferences';
import {
  closeDesktopNotifications,
  getDesktopPermission,
  useDesktopPermission,
} from './desktopNotifications';
import {
  DesktopPermissionButton,
  getBlockedNotificationsHelp,
} from './DesktopPermissionButton';

const describePermission = (
  permission: ReturnType<typeof getDesktopPermission>,
) => {
  switch (permission) {
    case 'granted':
      return translate('Desktop notifications are on in this browser.');
    case 'default':
      return translate('Desktop notifications are off in this browser.');
    case 'denied':
      return getBlockedNotificationsHelp();
    default:
      return translate('This browser cannot show desktop notifications.');
  }
};

/**
 * Whether this browser shows desktop notifications, and whether they show
 * the message text. Both are per browser.
 */
export const DesktopNotificationSettings: FC = () => {
  const permission = useDesktopPermission();
  const { showMessageText } = useDesktopNotificationPreferences();

  const changeShowMessageText = (on: boolean) => {
    setShowMessageText(on);
    // One shown with text would stay in the notification centre.
    if (!on) void closeDesktopNotifications();
  };

  return (
    <>
      <div
        className={cn(
          'flex items-center justify-between gap-3',
          permission !== 'unsupported' && 'mb-5',
        )}
      >
        <div>{describePermission(permission)}</div>
        {permission === 'default' && <DesktopPermissionButton />}
      </div>
      {permission !== 'unsupported' && (
        <Switch
          label={translate('Show message text in desktop notifications')}
          description={translate(
            'Otherwise a notification names only the sender and the project. Text is never shown while you share your screen.',
          )}
          checked={showMessageText}
          onCheckedChange={changeShowMessageText}
        />
      )}
    </>
  );
};
