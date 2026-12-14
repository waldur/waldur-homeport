import { ArrowSquareOutIcon } from '@phosphor-icons/react';

import { buttonVariants, cn } from 'waldur-ui';

import { translate } from '@/i18n';
import { useQuickShortcuts } from '@/navigation/useQuickShortcuts';
import { Call } from '@/proposals/types';

const CALL_FORMS_APP = 'call-forms';

/**
 * Where the Call forms app edits the call's form: only for users who are
 * offered the app, and only when the call has a form to edit.
 */
export const useCallFormsHref = (
  call: Pick<Call, 'uuid' | 'compliance_checklist'>,
) => {
  const { apps } = useQuickShortcuts();
  const app = apps.find((item) => item.key === CALL_FORMS_APP);
  return app && call.compliance_checklist
    ? `${app.href}?call=${encodeURIComponent(call.uuid)}`
    : null;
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
  call: Pick<Call, 'uuid' | 'compliance_checklist'>;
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
      {translate('Edit in Call forms')}
      <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
    </a>
  );
};
