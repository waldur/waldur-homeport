import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  proposalProposalsReopenContribution,
  ProposalWorkflowStepInstance,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { DateTimeGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

import { proposalContributionsKey } from './queries';

interface ReopenContributionDialogProps {
  resolve: {
    proposal: Pick<Proposal, 'uuid'>;
    step: ProposalWorkflowStepInstance;
    /** What is reopened: one of the two. */
    contributionUuid?: string;
    reviewUuid?: string;
    /** Whose work it is: the person, or the offering. */
    title: string;
    /** The proposal has moved on: the step stays completed. */
    revision: boolean;
    /** An additional assessment, which the step does not wait for. */
    additional?: boolean;
    refetch?(): void;
  };
}

interface FormValues {
  message?: string;
  due_at?: string | Date | null;
}

const validateMessage = (value?: string) =>
  value?.trim() ? undefined : translate('This field is required.');

const validateDueAt = (value: string | Date | null) =>
  value && new Date(value) <= new Date()
    ? translate('The due date must be in the future.')
    : undefined;

/** What reopening does, for whoever is about to. */
const explain = (isReview: boolean, revision: boolean, additional: boolean) =>
  [
    isReview
      ? translate(
          'The reviewer revises the review and submits it again. Its scores and comments are kept to start from; its score counts again once resubmitted.',
        )
      : additional
        ? translate(
            'The author revises the additional assessment and submits it again. Its answers are kept, and the step does not wait for it.',
          )
        : translate(
            'The contributor revises the contribution and submits it again. Its answers are kept; its outcome counts again once resubmitted.',
          ),
    revision
      ? translate(
          'The step stays completed and the proposal stays where it is; later steps read the revised version.',
        )
      : null,
    translate('The applicant is not told.'),
  ]
    .filter(Boolean)
    .join(' ');

/**
 * Reopens a submitted contribution, or a submitted review, for whoever wrote
 * it: with what is to change, and by when.
 */
export const ReopenContributionDialog: FC<ReopenContributionDialogProps> = ({
  resolve: {
    proposal,
    step,
    contributionUuid,
    reviewUuid,
    title,
    revision,
    additional = false,
    refetch,
  },
}) => {
  const openedAt = useMemo(() => new Date(), []);
  const isReview = Boolean(reviewUuid);
  const reopen = useManagedMutation<any, any, FormValues>({
    mutationFn: ({ message, due_at }) =>
      proposalProposalsReopenContribution({
        path: { uuid: proposal.uuid },
        body: {
          ...(reviewUuid
            ? { review_uuid: reviewUuid }
            : { contribution_uuid: contributionUuid }),
          message: message!.trim(),
          ...(due_at ? { due_at: new Date(due_at).toISOString() } : {}),
        },
      }),
    successMessage: isReview
      ? translate('The review has been reopened.')
      : translate('The contribution has been reopened.'),
    errorMessage: isReview
      ? translate('Unable to reopen the review.')
      : translate('Unable to reopen the contribution.'),
    refetch,
    invalidateQueries: [
      { queryKey: proposalContributionsKey(proposal.uuid) },
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
      ...(isReview
        ? [
            { queryKey: ['ProposalReviewsDialog', proposal.uuid] },
            { queryKey: ['ReviewDetail', reviewUuid] },
          ]
        : []),
    ],
  });
  return (
    <Form<FormValues>
      onSubmit={(values) => reopen.mutate(values)}
      render={({ handleSubmit, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Request changes')}
            subtitle={explain(isReview, revision, additional)}
            footer={
              <>
                <CloseDialogButton disabled={reopen.isPending} />
                <SubmitButton
                  submitting={reopen.isPending}
                  disabled={invalid}
                  label={translate('Request changes')}
                />
              </>
            }
          >
            <PropertyList variant="summary" className="mb-5">
              <PropertyItem label={translate('Step')} value={step.step_name} />
              <PropertyItem
                label={
                  isReview
                    ? translate('Reviewer')
                    : step.per_requested_offering
                      ? translate('Offering')
                      : translate('Contributor')
                }
                value={title}
              />
            </PropertyList>
            <TextGroup
              name="message"
              label={
                isReview
                  ? translate('Message to the reviewer')
                  : translate('Message to the contributor')
              }
              required
              validate={validateMessage}
              maxLength={2000}
              placeholder={translate('What should be revised')}
            />
            <DateTimeGroup
              name="due_at"
              label={translate('Due date')}
              description={
                !isReview && step.status === 'active'
                  ? translate('Optional. Left empty, it is due with its step.')
                  : translate(
                      "Optional. Left empty, the step's duration counts from now.",
                    )
              }
              minDate={openedAt}
              validate={validateDueAt}
              forceTouched
              placeholder={translate('Select date and time...')}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
