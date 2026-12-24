import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  proposalProposalsReopenContribution,
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';

import { isOverruled } from 'waldur-proposals';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { DateTimeGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

import { proposalContributionsKey } from './queries';

type ReopenedAssessment = Pick<
  StepContribution,
  'is_additional' | 'is_picked' | 'stands' | 'status'
>;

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
    /** The contribution, to tell what reopening it does to a pick. */
    assessment?: ReopenedAssessment;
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
const explain = (
  isReview: boolean,
  revision: boolean,
  assessment?: ReopenedAssessment,
) => {
  const additional = Boolean(assessment?.is_additional);
  const overruled = Boolean(assessment && isOverruled(assessment));
  return [
    isReview
      ? translate(
          'The reviewer revises the review and submits it again. Its scores and comments are kept to start from; its score counts again once resubmitted.',
        )
      : additional || overruled
        ? translate(
            'The author revises the assessment and submits it again. Its answers are kept.',
          )
        : translate(
            'The contributor revises the contribution and submits it again. Its answers are kept; its outcome counts again once resubmitted.',
          ),
    revision
      ? translate(
          'The step stays completed and the proposal stays where it is; later steps read the revised version.',
        )
      : assessment?.is_picked
        ? translate(
            'It is no longer picked: once it is submitted again, the assessment that stands is picked anew.',
          )
        : additional || overruled
          ? translate(
              'The step waits for it, and submitting it again undoes a pick made for the offering.',
            )
          : null,
    translate('The applicant is not told.'),
  ]
    .filter(Boolean)
    .join(' ');
};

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
    assessment,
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
            subtitle={explain(isReview, revision, assessment)}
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
