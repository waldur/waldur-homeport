import { FC, useState } from 'react';

import {
  StepNotificationsDialog as SharedStepNotificationsDialog,
  StepNotificationsDialogProps,
  StepWordingPageProps,
} from 'waldur-proposals';
import { AlertItem } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { useUser } from '@/workspace/hooks';

import { canEditMailOf } from './canEditMail';
import { previewErrorText } from './errors';
import { MailCustomisePane } from './MailCustomisePane';
import { useCallForMail } from './queries';

const WordingPage: FC<StepWordingPageProps> = ({
  callUuid,
  target,
  preview,
  footerSlot,
  onDirtyChange,
}) => {
  const [status, setStatus] = useState<HTMLParagraphElement | null>(null);
  if (preview.isLoading) return <LoadingSpinner />;
  if (!preview.data) {
    return (
      <AlertItem variant="warning" title={previewErrorText(preview.error)} />
    );
  }
  return (
    <div data-testid="step-notification-wording">
      <p ref={setStatus} className="text-quaternary text-sm mb-3" />
      <MailCustomisePane
        callUuid={callUuid}
        mailKey={preview.data.key}
        target={target}
        footerSlot={footerSlot}
        statusSlot={status}
        defaultScope="step"
        onDirtyChange={onDirtyChange}
      />
    </div>
  );
};

/**
 * The mail a step sends (waldur-proposals), with the portal's editor on its
 * Wording page and the rights of the signed-in user.
 */
export const StepNotificationsDialog: FC<
  Pick<StepNotificationsDialogProps, 'resolve'>
> = ({ resolve }) => {
  const user = useUser();
  const { data: call } = useCallForMail(resolve.callUuid);
  return (
    <SharedStepNotificationsDialog
      resolve={resolve}
      canEdit={canEditMailOf(user, call)}
      rounds={call?.rounds}
      wordingPage={WordingPage}
    />
  );
};
