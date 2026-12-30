import { useRouter } from '@uirouter/react';
import { FC } from 'react';

import {
  MailDialog as SharedMailDialog,
  MailDialogProps,
} from 'waldur-proposals/src/notifications/MailDialog';
import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';

import { useCanEditMail } from './canEditMail';
import { CALL_MAIL_STATE, mailPageParams } from './mailPage';

/**
 * A mail sent without a rule (waldur-proposals). Its wording is changed on
 * its page.
 */
export const MailDialog: FC<Pick<MailDialogProps, 'resolve'>> = ({
  resolve,
}) => {
  const { callUuid, target } = resolve;
  const router = useRouter();
  const canEdit = useCanEditMail(callUuid);
  return (
    <SharedMailDialog
      resolve={resolve}
      wordingAction={
        canEdit && (
          <BaseButton
            variant="primary"
            size="lg"
            className="min-w-dialog-action"
            label={translate('Edit')}
            onClick={() =>
              router.stateService.go(CALL_MAIL_STATE, {
                call_uuid: callUuid,
                ...mailPageParams(target),
              })
            }
          />
        )
      }
    />
  );
};
