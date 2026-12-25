import { FC } from 'react';
import { Form } from 'react-final-form';
import { proposalProposalsReviewResubmission } from 'waldur-js-client';

import { required } from '@/core/validators';
import { RadioGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

import { earlierProposalLabel } from './ResubmissionField';

interface FormValues {
  decision: 'confirm' | 'clear';
  reason?: string;
}

const getClearText = () =>
  translate(
    'The link is removed and the proposal is evaluated as a new one. The applicant cannot name an earlier proposal again. Answers an expert already saved from the earlier report stay.',
  );

const getChoices = () => [
  {
    value: 'confirm',
    label: translate('Confirm the resubmission'),
    description: translate(
      'Where the earlier proposal has a report, the evaluators read it and the form of the new one starts from it.',
    ),
  },
  {
    value: 'clear',
    label: translate('Not a resubmission'),
    description: getClearText(),
  },
];

/**
 * The call's managers confirm that a proposal resubmits the earlier one its
 * applicant names, or clear the link, until the report that starts from the
 * earlier one is submitted. Once confirmed, clearing is all that is left.
 */
export const ReviewResubmissionDialog: FC<{
  resolve: { proposal: Proposal; refetch?(): void };
}> = ({ resolve: { proposal, refetch } }) => {
  const confirmed = Boolean(proposal.resubmission_confirmed_at);
  const review = useManagedMutation<any, any, FormValues>({
    mutationFn: (values) =>
      proposalProposalsReviewResubmission({
        path: { uuid: proposal.uuid },
        body: {
          confirmed: values.decision === 'confirm',
          reason: values.reason?.trim() ?? '',
        },
      }),
    successMessage: translate('The resubmission has been reviewed.'),
    errorMessage: translate('Unable to review the resubmission.'),
    refetch,
    invalidateQueries: [{ queryKey: proposalWorkflowStatesKey(proposal.uuid) }],
  });
  return (
    <Form<FormValues>
      initialValues={{ decision: confirmed ? 'clear' : 'confirm' }}
      onSubmit={(values) => review.mutateAsync(values)}
      render={({ handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              confirmed
                ? translate('Remove the resubmission link')
                : translate('Review resubmission')
            }
            subtitle={translate('The applicant names {proposal}.', {
              proposal: earlierProposalLabel(proposal.resubmission_of),
            })}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={submitting}
                  label={
                    confirmed ? translate('Remove link') : translate('Save')
                  }
                />
              </>
            }
          >
            {confirmed ? (
              <p>{getClearText()}</p>
            ) : (
              <RadioGroup
                name="decision"
                label={translate('Decision')}
                choices={getChoices()}
                validate={required}
                required
              />
            )}
            <TextGroup
              name="reason"
              maxLength={2000}
              label={translate('Reason')}
              description={translate(
                'Recorded on the proposal, for the call team only.',
              )}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
