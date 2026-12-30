import { useCallback, useRef } from 'react';

import { useModal } from '@/modal/actions';

import { MailDialog } from './MailDialog';
import { MailTarget } from './queries';
import { StepNotificationsDialog } from './StepNotificationsDialog';

/**
 * Opens one mail of the call. A step's mail opens in the step's
 * notifications, on its preview, where its rule and wording are changed
 * too; a mail sent regardless of rules opens its preview, whose Edit leads
 * to its wording's page. A no-op without a call.
 *
 * The opener keeps its identity while a dialog opens and closes (the modal's
 * `openDialog` does not): a table whose cells are built from it would
 * otherwise remount them, and the button focused when the dialog opened
 * would be gone when it closes.
 */
export const useOpenMailDialog = (callUuid?: string) => {
  const { openDialog } = useModal();
  const openRef = useRef(openDialog);
  openRef.current = openDialog;
  return useCallback(
    (target: MailTarget, title?: string) => {
      if (!callUuid) return;
      if (target.step) {
        openRef.current(StepNotificationsDialog, {
          resolve: {
            callUuid,
            stepKey: target.step,
            stepName: target.stepName,
            mail: {
              trigger: target.trigger,
              recipient: target.recipient,
              daysBefore: target.daysBefore,
              proposalRole: target.proposalRole,
            },
          },
          size: 'xl',
        });
        return;
      }
      openRef.current(MailDialog, {
        resolve: { callUuid, target, title },
        size: 'xl',
      });
    },
    [callUuid],
  );
};
