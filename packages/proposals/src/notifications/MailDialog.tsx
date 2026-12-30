import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  AlertItem,
  CloseDialogButton,
  LoadingSpinner,
  ModalDialog,
} from 'waldur-ui';

import { previewErrorText } from './errors';
import { MailView } from './MailView';
import { MailTarget, useMailPreview, useMailTypes } from './queries';

export interface MailDialogProps {
  resolve: {
    callUuid: string;
    target: MailTarget;
    /** What the mail was opened as; its mail type's name when left out. */
    title?: string;
  };
  /** The way to the mail's wording, for whoever may change it: left out for a
   * mail kept in the portal's wording. */
  wordingAction?: ReactNode;
  /** Whether the preview is read again on coming back to the page, as after
   * wording the mail on another. */
  wordedElsewhere?: boolean;
}

/**
 * One mail of the call sent without a rule, as it would be sent on a
 * synthetic proposal of the call. Nothing is sent.
 */
export const MailDialog: FC<MailDialogProps> = ({
  resolve: { callUuid, target, title },
  wordingAction,
  wordedElsewhere = false,
}) => {
  const preview = useMailPreview(callUuid, target, true, wordedElsewhere);
  // A mail kept in the portal's wording is not among those a call words.
  const { data: mailTypes } = useMailTypes(callUuid);
  const isWorded = mailTypes?.some((type) => type.key === preview.data?.key);

  return (
    <ModalDialog
      title={title ?? preview.data?.label ?? translate('Mail')}
      subtitle={translate(
        'As it would be sent on an example proposal of this call. Nothing is sent, and no real person is named.',
      )}
      footer={
        <>
          <CloseDialogButton label={translate('Close')} />
          {isWorded && wordingAction}
        </>
      }
    >
      {preview.isLoading ? (
        <LoadingSpinner />
      ) : preview.error ? (
        <AlertItem
          variant="warning"
          role="alert"
          title={previewErrorText(preview.error)}
        />
      ) : preview.data ? (
        <MailView mail={preview.data} />
      ) : null}
    </ModalDialog>
  );
};
