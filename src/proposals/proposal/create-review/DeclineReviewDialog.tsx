import { FC } from 'react';
import { Form } from 'react-final-form';
import { proposalReviewsReject } from 'waldur-js-client';

import { validateMaxLength } from '@/core/validators';
import { SubmitButton, TextGroup } from '@/form';
import { formatJsxTemplate, translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ProposalReview } from '@/proposals/types';

/** Mirrors REVIEW_DECLINE_REASON_MAX_LENGTH in proposal/serializers.py. */
const REASON_MAX_LENGTH = 2000;

const validateReason = validateMaxLength(REASON_MAX_LENGTH);

interface DeclineReviewFormValues {
  reason?: string;
}

interface DeclineReviewDialogProps {
  resolve: {
    review: Pick<ProposalReview, 'uuid' | 'proposal_name'>;
    refetch?(): void;
  };
}

/** Sends back a review its reviewer had accepted, with a reason if they give
 * one: the call's managers read it to choose who reviews instead. */
export const DeclineReviewDialog: FC<DeclineReviewDialogProps> = ({
  resolve: { review, refetch },
}) => {
  const decline = useManagedMutation<any, any, DeclineReviewFormValues>({
    mutationFn: (values) => {
      const reason = values.reason?.trim();
      return proposalReviewsReject({
        path: { uuid: review.uuid },
        body: reason ? { reason } : {},
      });
    },
    successMessage: translate('Review has been declined.'),
    errorMessage: translate('Unable to decline review.'),
    refetch,
  });

  return (
    <Form<DeclineReviewFormValues>
      onSubmit={(values) => decline.mutate(values)}
    >
      {({ handleSubmit, hasValidationErrors }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Decline review')}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={decline.isPending}
                  disabled={hasValidationErrors}
                  label={translate('Decline review')}
                  variant="danger"
                />
              </>
            }
          >
            <p className="mb-4">
              {translate(
                'Are you sure you want to decline the review of {name}?',
                { name: <b>{review.proposal_name}</b> },
                formatJsxTemplate,
              )}
            </p>
            <TextGroup
              name="reason"
              label={translate('Reason')}
              description={translate(
                "Optional, for example a conflict of interest. The call's managers see it; the applicants do not.",
              )}
              maxCharacters={REASON_MAX_LENGTH}
              validate={validateReason}
            />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
