import { useCallback, useRef } from 'react';
import {
  StepNotificationsDialog,
  StepNotificationsDialogProps,
} from 'waldur-proposals';
import { useModal } from 'waldur-ui';

import { useCall } from '../queries';

import { PortalWordingLink } from './PortalWordingLink';

type StepMailResolve = StepNotificationsDialogProps['resolve'] & {
  canEdit: boolean;
};

/** The mail of a step (waldur-proposals). The call is only read for its
 * rounds, so the dialog does not wait for it. */
export const StepMailDialog = ({ resolve }: { resolve: StepMailResolve }) => {
  const { data: call } = useCall(resolve.callUuid);
  return (
    <StepNotificationsDialog
      resolve={resolve}
      canEdit={resolve.canEdit}
      rounds={call?.rounds}
      portalWordingLink={<PortalWordingLink />}
    />
  );
};

/**
 * Opens a step's mail. The opener keeps its identity, which the modal's own
 * does not: cells built from it stay mounted, and focus returns to the button
 * that opened the dialog.
 */
export const useOpenStepMail = (callUuid: string, canEdit: boolean) => {
  const { openDialog } = useModal();
  const openRef = useRef(openDialog);
  openRef.current = openDialog;
  return useCallback(
    (resolve: Omit<StepMailResolve, 'callUuid' | 'canEdit'>) =>
      openRef.current(StepMailDialog, {
        resolve: { callUuid, canEdit, ...resolve },
        size: 'xl',
      }),
    [callUuid, canEdit],
  );
};
