import { FC, ReactNode, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  AlertItem,
  CloseDialogButton,
  LoadingSpinner,
  ModalDialog,
} from 'waldur-ui';

import { previewErrorText } from './errors';
import { MailPages, MailWordingPage, useUnsavedPage } from './MailPages';
import { MailView } from './MailView';
import { mailKeyOf, MailTarget, useMailPreview, useMailTypes } from './queries';

type Page = 'preview' | 'wording';

const PAGES: Page[] = ['preview', 'wording'];

export interface MailDialogProps {
  resolve: {
    callUuid: string;
    target: MailTarget;
    /** What the mail was opened as; its mail type's name when left out. */
    title?: string;
    /** The page to open on: the preview by default. */
    page?: Page;
  };
  /** Whether the user words the mail here, on a page beside its preview. */
  canWord?: boolean;
  /** Staff's way to the portal's own wording, on that page. */
  portalWordingLink?: ReactNode;
  /** The way to a mail worded on a page of its own, for whoever may change
   * it. Neither shows for a mail kept in the portal's wording. */
  wordingAction?: ReactNode;
}

/**
 * One mail of the call sent without a rule, or a mail type every step
 * shares: as it would be sent on a synthetic proposal of the call, and the
 * call's own wording of it. Leaving a wording not saved asks first.
 */
export const MailDialog: FC<MailDialogProps> = ({
  resolve: { callUuid, target, title, page: opened = 'preview' },
  canWord = false,
  portalWordingLink,
  wordingAction,
}) => {
  // A mail kept in the portal's wording is not among those a call words.
  const mailTypes = useMailTypes(callUuid);
  const mailKey = mailKeyOf(target);
  const isWorded = mailTypes.data?.some((type) => type.key === mailKey);
  const [chosen, setPage] = useState<Page>(opened);
  const page = canWord && isWorded ? chosen : 'preview';
  // Which of the two pages to show is not known yet.
  const isOpening = chosen === 'wording' && mailTypes.isLoading;
  const preview = useMailPreview(
    callUuid,
    target,
    page === 'preview' && !isOpening,
  );
  const { setDirty, leave } = useUnsavedPage();
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);

  return (
    <ModalDialog
      title={title ?? preview.data?.label ?? translate('Mail')}
      subtitle={
        page === 'wording'
          ? translate("What this call sends in place of the portal's wording.")
          : translate(
              'As it would be sent on an example proposal of this call. Nothing is sent, and no real person is named.',
            )
      }
      extra={
        canWord && isWorded ? (
          <div className="w-full" data-testid="mail-dialog-pages">
            <MailPages
              pages={PAGES}
              page={page}
              onChange={(next) => leave(() => setPage(next))}
            />
          </div>
        ) : undefined
      }
      footer={
        <>
          {/* The wording's own buttons take the footer (the header's close
              button stays). */}
          {page === 'preview' && (
            <>
              <CloseDialogButton label={translate('Close')} />
              {isWorded && wordingAction}
            </>
          )}
          <div ref={setFooter} className="contents" />
        </>
      }
    >
      {isOpening ? (
        <LoadingSpinner />
      ) : page === 'wording' ? (
        <MailWordingPage
          callUuid={callUuid}
          mailKey={mailKey}
          target={target}
          footerSlot={footer}
          onDirtyChange={setDirty}
          portalWordingLink={portalWordingLink}
        />
      ) : preview.isFetching ? (
        // Not the mail read before: its wording may have just been saved.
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
