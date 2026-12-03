import { BellIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { DialogSection } from 'waldur-ui';

import { translate } from '@/i18n';
import { isChatNotificationsEnabled } from '@/matrix/utils';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';

import { ChatEmailLevelSetting, ChatPauseSetting } from './ChatEmailSettings';
import { DesktopNotificationSettings } from './DesktopNotificationSettings';
import { RoomNotificationSettings } from './RoomNotificationSettings';
import { useChatEmailSettings } from './useChatEmailSettings';

/**
 * Every way chat reaches the user, in one place: the pause over all of them,
 * desktop notifications in this browser, email, and each room's level.
 */
export const ChatNotificationSettingsDialog: FC = () => {
  // Without settings (no chat account yet, or a failed load) there is no
  // pause or email to show.
  const { data } = useChatEmailSettings();
  // Off, Waldur notifies of nothing; room levels are the chat's own and
  // every Matrix client reads them.
  const notifies = isChatNotificationsEnabled();

  return (
    <ModalDialog
      title={translate('Notification settings')}
      subtitle={translate(
        'How chat reaches you when someone mentions you or writes in a room.',
      )}
      iconNode={<BellIcon weight="bold" />}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <div className="flex flex-col gap-6">
        {notifies && data && (
          <DialogSection
            title={translate('Pause')}
            description={translate(
              'While paused, you get no chat email and Waldur shows no chat notifications. Unread messages wait until the pause ends.',
            )}
          >
            <ChatPauseSetting />
          </DialogSection>
        )}
        {notifies && (
          <DialogSection
            title={translate('Desktop notifications')}
            description={translate('This browser')}
          >
            <DesktopNotificationSettings />
          </DialogSection>
        )}
        {notifies && data && (
          <DialogSection
            title={translate('Email')}
            description={translate('Your account')}
          >
            <ChatEmailLevelSetting />
          </DialogSection>
        )}
        <DialogSection
          title={translate('Rooms')}
          description={translate('Your account')}
        >
          <RoomNotificationSettings />
        </DialogSection>
      </div>
    </ModalDialog>
  );
};
