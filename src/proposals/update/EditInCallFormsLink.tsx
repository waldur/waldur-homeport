import { ArrowSquareOutIcon } from '@phosphor-icons/react';

import { buttonVariants, cn } from 'waldur-ui';

import { translate } from '@/i18n';
import { useQuickShortcuts } from '@/navigation/useQuickShortcuts';
import { Call } from '@/proposals/types';

const CALL_FORMS_APP = 'call-forms';

type CallFormFields = Pick<
  Call,
  | 'uuid'
  | 'compliance_checklist'
  | 'compliance_checklist_shared'
  | 'has_proposals'
>;

/**
 * Where the Call forms app edits the call's form, or starts one while the
 * call has none: only for users who are offered the app. Once the call has
 * proposals and still no form, the app has nothing to offer.
 */
export const useCallFormsHref = (
  call: Pick<CallFormFields, 'uuid' | 'compliance_checklist' | 'has_proposals'>,
) => {
  const { apps } = useQuickShortcuts();
  const app = apps.find((item) => item.key === CALL_FORMS_APP);
  return app && (call.compliance_checklist || !call.has_proposals)
    ? `${app.href}?call=${encodeURIComponent(call.uuid)}`
    : null;
};

/** What the call's form is, in the words of the notice on its tabs. */
export const callFormsNoticeTitle = (call: Omit<CallFormFields, 'uuid'>) => {
  if (!call.compliance_checklist) {
    return translate(
      'This call has no application form. Choose a ready form below, or start a form of the call’s own in Call forms: blank, from a template or from another call.',
    );
  }
  if (call.compliance_checklist_shared) {
    return call.has_proposals
      ? translate(
          'This application form is shared with other calls or the whole portal, so only staff can change its questions.',
        )
      : translate(
          'This application form is shared with other calls or the whole portal. To change its questions, make a copy of the call’s own in Call forms.',
        );
  }
  return translate(
    'The questions of the application form are edited in Call forms.',
  );
};

/**
 * The Call forms app's page of what the checks found in the call's forms,
 * for users who are offered the app.
 */
export const useCallFormChecksHref = (callUuid: string) => {
  const { apps } = useQuickShortcuts();
  const app = apps.find((item) => item.key === CALL_FORMS_APP);
  return app
    ? `${app.href.replace(/\/?$/, '/')}checks/?call=${encodeURIComponent(callUuid)}`
    : null;
};

export const EditInCallFormsLink = ({
  call,
  className,
}: {
  call: Pick<CallFormFields, 'uuid' | 'compliance_checklist' | 'has_proposals'>;
  className?: string;
}) => {
  const href = useCallFormsHref(call);
  if (!href) {
    return null;
  }
  return (
    <a
      href={href}
      className={cn(
        buttonVariants({ variant: 'tertiary', size: 'sm' }),
        'gap-1',
        className,
      )}
    >
      {call.compliance_checklist
        ? translate('Edit in Call forms')
        : translate('Start in Call forms')}
      <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
    </a>
  );
};
