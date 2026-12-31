import { useCallback, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowDescriptionAlwaysSent } from 'waldur-js-client';
import { SectionCard } from 'waldur-layout';
import { MailTarget, useMailSettings, useMailTypes } from 'waldur-proposals';
import { AlwaysSentTable } from 'waldur-proposals/src/notifications/AlwaysSentTable';
import {
  MailDialog,
  MailDialogProps,
} from 'waldur-proposals/src/notifications/MailDialog';
import { LoadingSpinner, useModal } from 'waldur-ui';

import { EditableCall, isArchived } from '../queries';

import { PortalWordingLink } from './PortalWordingLink';

type OtherMailResolve = MailDialogProps['resolve'] & { canEdit: boolean };

/** A mail of no one step (waldur-proposals), worded here. */
export const OtherMailDialog = ({ resolve }: { resolve: OtherMailResolve }) => (
  <MailDialog
    resolve={resolve}
    canWord={resolve.canEdit}
    portalWordingLink={<PortalWordingLink />}
  />
);

/** Opens such a mail. The opener keeps its identity, which the modal's own
 * does not (see `useOpenStepMail`). */
export const useOpenOtherMail = (callUuid: string, canEdit: boolean) => {
  const { openDialog } = useModal();
  const openRef = useRef(openDialog);
  openRef.current = openDialog;
  return useCallback(
    (target: MailTarget, title: string, page?: OtherMailResolve['page']) =>
      openRef.current(OtherMailDialog, {
        resolve: { callUuid, target, title, page, canEdit },
        size: 'xl',
      }),
    [callUuid, canEdit],
  );
};

/** The mail the call sends without a rule, and what it switches off. */
export const OtherMail = ({
  call,
  mails,
}: {
  call: EditableCall;
  mails: WorkflowDescriptionAlwaysSent[];
}) => {
  const callUuid = call.uuid;
  const canEdit = !isArchived(call);
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  // Switched in the portal too, usually open in another tab. The table draws
  // the error of a failed read.
  const settings = useMailSettings(callUuid, 'always');
  const mailTypes = useMailTypes(callUuid);
  const onOpen = useOpenOtherMail(callUuid, canEdit);
  return (
    <SectionCard
      title={translate('Other mail')}
      description={
        canEdit
          ? translate(
              'Mail sent without a rule. Switch off what this call should not send, or open a mail to see it as it would be sent and to word it.',
            )
          : translate(
              'Mail sent without a rule. Open a mail to see it as it would be sent.',
            )
      }
      actions={<div ref={setExportSlot} className="flex empty:hidden" />}
    >
      {/* The first time only: the table reads both too, so taking it away
          while they are read again after an error would never end. */}
      {!settings.isFetched || !mailTypes.isFetched ? (
        <LoadingSpinner />
      ) : (
        <AlwaysSentTable
          mails={mails}
          callUuid={callUuid}
          canEdit={canEdit}
          onOpen={onOpen}
          showWording
          tableProps={{
            rows: mails,
            hasPagination: false,
            enableExport: true,
            portal: { toolbar: exportSlot ?? undefined },
          }}
        />
      )}
    </SectionCard>
  );
};
