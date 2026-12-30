import { FC } from 'react';

import { cn, FormText, Switch } from 'waldur-ui';

import { ENV } from '@/core/config';
import { translate } from '@/i18n';

import {
  setPushWhenClosed,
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
import {
  isPushOffered,
  syncPushSubscription,
  usePushSyncOutcome,
} from './pushSubscription';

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
 * Whether this browser shows desktop notifications, whether they show the
 * message text, and whether they also come while the site is closed. All per
 * browser.
 */
export const DesktopNotificationSettings: FC = () => {
  const permission = useDesktopPermission();
  const { showMessageText, pushWhenClosed } =
    useDesktopNotificationPreferences();
  const pushOutcome = usePushSyncOutcome();
  const pushOffered = isPushOffered() && pushOutcome !== 'unavailable';

  const changeShowMessageText = (on: boolean) => {
    setShowMessageText(on);
    // One shown with text would stay in the notification centre.
    if (!on) void closeDesktopNotifications();
  };

  const changePushWhenClosed = (on: boolean) => {
    setPushWhenClosed(on);
    void syncPushSubscription();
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
          description={
            pushOffered
              ? translate(
                  'Otherwise a notification names only the sender and the site. Text is never shown while you share your screen, nor in notifications sent while {siteName} is closed.',
                  { siteName: ENV.plugins.WALDUR_CORE.SITE_NAME },
                )
              : translate(
                  'Otherwise a notification names only the sender and the site. Text is never shown while you share your screen.',
                )
          }
          checked={showMessageText}
          onCheckedChange={changeShowMessageText}
        />
      )}
      {permission === 'granted' && pushOffered && (
        // A block of its own: both switches are inline-flex, and would
        // otherwise share a line when they fit.
        <div className="mt-5">
          <Switch
            label={translate('Also when {siteName} is closed', {
              siteName: ENV.plugins.WALDUR_CORE.SITE_NAME,
            })}
            description={translate(
              "Sent through your browser maker's push service. Shows who wrote, never what.",
            )}
            checked={pushWhenClosed}
            onCheckedChange={changePushWhenClosed}
          />
          {pushWhenClosed && pushOutcome === 'failed' && (
            <FormText variant="warning">
              {translate(
                "This didn't work in this browser. Reload the page to try again.",
              )}
            </FormText>
          )}
        </div>
      )}
    </>
  );
};
