import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { translate } from 'waldur-i18n-runtime';
import {
  StepNotificationsDialog,
  StepNotificationsDialogProps,
  StepWordingPageProps,
} from 'waldur-proposals';
import {
  AppLink,
  buttonVariants,
  CloseDialogButton,
  useModal,
} from 'waldur-ui';

import { mailWordingUrl } from '../links';
import { useCall } from '../queries';

/** The way to the portal, which words the call's mail. */
const WordingInPortal = ({
  callUuid,
  target,
  footerSlot,
}: StepWordingPageProps) => (
  <>
    <p className="mb-0 text-tertiary">
      {translate(
        "The mail's subject and text are changed in the portal, for this step alone or for every step of the call.",
      )}
    </p>
    {footerSlot &&
      createPortal(
        <>
          <CloseDialogButton label={translate('Close')} />
          <AppLink
            to={mailWordingUrl(callUuid, target)}
            className={buttonVariants({ variant: 'primary', size: 'lg' })}
          >
            {translate('Change the wording in the portal')}
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
          </AppLink>
        </>,
        footerSlot,
      )}
  </>
);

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
      wordingPage={WordingInPortal}
      wordedElsewhere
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
