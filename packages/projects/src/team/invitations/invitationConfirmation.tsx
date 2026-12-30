import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';

/**
 * The dialog Resend and Cancel show where the change needs confirming. The
 * buttons name what they do: a plain "Cancel" to dismiss would read as
 * canceling the invitation.
 */
export const invitationConfirmation = (
  question: string,
  note: ReactNode,
  positiveButton: string,
) => ({
  title: translate('Confirmation'),
  body: (
    <>
      {question}
      <p className="mt-1.5 mb-0">{note}</p>
    </>
  ),
  options: { positiveButton, negativeButton: translate('Back') },
});
