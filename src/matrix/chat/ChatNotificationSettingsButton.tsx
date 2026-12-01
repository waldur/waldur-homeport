import { BellIcon, BellSlashIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { isChatNotificationsEnabled } from '@/matrix/utils';
import { useModal } from '@/modal/actions';

import { ChatNotificationSettingsDialog } from './ChatNotificationSettingsDialog';
import {
  isChatEmailPaused,
  useChatEmailSettings,
} from './useChatEmailSettings';

/** The room list's way to every chat notification setting; shows a pause. */
export const ChatNotificationSettingsButton: FC = () => {
  const { openDialog } = useModal();
  const { data } = useChatEmailSettings();
  const paused = isChatNotificationsEnabled() && isChatEmailPaused(data);
  return (
    <BaseButton
      iconNode={
        paused ? <BellSlashIcon weight="bold" /> : <BellIcon weight="bold" />
      }
      tooltip={
        paused
          ? translate('Notification settings (paused)')
          : translate('Notification settings')
      }
      onClick={() => openDialog(ChatNotificationSettingsDialog, { size: 'lg' })}
      variant="tertiary-ghost"
      size="md"
    />
  );
};
