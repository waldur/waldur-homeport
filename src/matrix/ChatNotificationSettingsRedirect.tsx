import { FC, useEffect } from 'react';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { ModalService } from '@/modal/actions';
import { router } from '@/router';

import { ChatNotificationSettingsDialog } from './chat/ChatNotificationSettingsDialog';
import { isMatrixChatEnabled } from './utils';

/**
 * Where chat mail sends the user to change how chat reaches them: their
 * dashboard, with the notification settings open over it.
 */
export const ChatNotificationSettingsRedirect: FC = () => {
  useEffect(() => {
    void router.stateService
      .go('profile.details', {}, { location: 'replace' })
      // Opened after the move: a finished transition closes every dialog.
      .then(() => {
        if (isMatrixChatEnabled()) {
          ModalService.open(ChatNotificationSettingsDialog, { size: 'lg' });
        }
      })
      // Superseded by the user's next navigation; nothing to report.
      .catch(() => undefined);
  }, []);
  return <LoadingSpinner />;
};
