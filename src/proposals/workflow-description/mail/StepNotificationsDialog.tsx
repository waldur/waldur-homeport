import { FC } from 'react';

import {
  StepNotificationsDialog as SharedStepNotificationsDialog,
  StepNotificationsDialogProps,
} from 'waldur-proposals';

import { useUser } from '@/workspace/hooks';

import { canEditMailOf } from './canEditMail';
import { PortalWordingLink } from './PortalWordingLink';
import { useCallForMail } from './queries';

/** The mail a step sends (waldur-proposals), with the rights of the
 * signed-in user. */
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
      portalWordingLink={<PortalWordingLink />}
    />
  );
};
