import { XIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { AlertItem, BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';

import {
  dismissPermissionNotice,
  useDesktopNotificationPreferences,
} from './desktopNotificationPreferences';
import { useDesktopPermission } from './desktopNotifications';
import {
  DesktopPermissionButton,
  getBlockedNotificationsHelp,
} from './DesktopPermissionButton';

/**
 * Offers desktop notifications once they would have helped: after the user's
 * first message, whose reply may come while they are away, or after a mention
 * that arrived while Waldur was hidden. Not on first load, where a prompt
 * would be refused out of habit.
 */
export const MatrixDesktopNotificationsNotice: FC = () => {
  const permission = useDesktopPermission();
  const { permissionNoticeDismissed, ownMessageSent, hiddenAsk } =
    useDesktopNotificationPreferences();

  if (
    permission === 'unsupported' ||
    permission === 'granted' ||
    permissionNoticeDismissed ||
    !(ownMessageSent || hiddenAsk)
  ) {
    return null;
  }
  // Blocked before it showed: only the browser's site settings can allow them
  // again. A refusal from its own button drops it instead, as the user just
  // said no; the dialog still has the instructions.
  const denied = permission === 'denied';
  return (
    <AlertItem
      type="floating"
      variant="info"
      className="mb-2"
      title={translate("Don't miss replies")}
      body={
        denied
          ? getBlockedNotificationsHelp()
          : translate(
              'Get a desktop notification when someone mentions you while Waldur is in the background.',
            )
      }
      actions={
        <>
          {!denied && (
            <DesktopPermissionButton onDenied={dismissPermissionNotice} />
          )}
          <BaseButton
            iconNode={<XIcon weight="bold" />}
            tooltip={translate('Dismiss')}
            onClick={dismissPermissionNotice}
            variant="text-primary"
          />
        </>
      }
    />
  );
};
