import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  requiredText,
  SelectGroup,
  SubmitButton,
  TextGroup,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalProposalsReturnContribution,
  StepContribution,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { CloseDialogButton, ModalDialog } from 'waldur-ui';

import { ProposalRef } from '../types';
import { proposalWorkflowStatesKey } from '../workflow/queries';

import { CommentedQuestion } from './approvals';
import { proposalContributionsKey } from './queries';

interface ReturnContributionValues {
  comment?: string;
  /** The questions commented on, and what is said about each. */
  questions?: string[];
  notes?: Record<string, string>;
}

interface ReturnContributionDialogProps {
  resolve: {
    proposal: ProposalRef;
    contribution: StepContribution;
    title: string;
    /** The questions of the step's form the approver read. */
    questions: CommentedQuestion[];
    refetch?(): void;
  };
}

/**
 * Returns a submitted contribution to its author, with what is to change:
 * a comment on the whole, and, where it helps, on single questions.
 */
export const ReturnContributionDialog: FC<ReturnContributionDialogProps> = ({
  resolve: { proposal, contribution, title, questions, refetch },
}) => {
  const giveBack = useManagedMutation<any, any, ReturnContributionValues>({
    mutationFn: ({ comment, questions: chosen, notes }) =>
      proposalProposalsReturnContribution({
        path: { uuid: proposal.uuid },
        body: {
          contribution_uuid: contribution.uuid,
          comment: comment!.trim(),
          question_comments: (chosen ?? []).map((uuid) => ({
            question_uuid: uuid,
            comment: notes![uuid].trim(),
          })),
        },
      }),
    successMessage: translate('Returned to its author with your comments.'),
    errorMessage: translate('Unable to return the contribution.'),
    refetch,
    invalidateQueries: [
      { queryKey: proposalContributionsKey(proposal.uuid) },
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
    ],
  });
  return (
    <Form<ReturnContributionValues>
      onSubmit={(values) => giveBack.mutate(values)}
    >
      {({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Return with comments: {name}', { name: title })}
            subtitle={translate(
              'The author revises it and submits it again. Everyone is then asked to approve the new version. The applicant is not told.',
            )}
            footer={
              <>
                <CloseDialogButton
                  variant="tertiary"
                  disabled={giveBack.isPending}
                />
                <SubmitButton
                  submitting={giveBack.isPending}
                  label={translate('Return')}
                />
              </>
            }
          >
            <TextGroup
              name="comment"
              label={translate('What should change')}
              required
              validate={requiredText}
              maxLength={2000}
            />
            {questions.length > 0 && (
              <SelectGroup
                name="questions"
                label={translate('Comment on single questions')}
                description={translate(
                  'Optional. The author sees each comment beside its question.',
                )}
                options={questions.map((question) => ({
                  value: question.uuid,
                  label: question.description,
                }))}
                simpleValue
                isMulti
                isClearable
                placeholder={translate('Select questions...')}
              />
            )}
            {questions
              .filter((question) => values.questions?.includes(question.uuid))
              .map((question) => (
                <TextGroup
                  key={question.uuid}
                  name={`notes.${question.uuid}`}
                  label={question.description}
                  required
                  validate={requiredText}
                  maxLength={2000}
                />
              ))}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
