import { PencilSimpleIcon } from '@phosphor-icons/react';
import { ComponentProps, FC, ReactNode, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  StepContribution,
  StepContributionWithAnswers,
} from 'waldur-js-client';
import { AlertItem, BaseButton } from 'waldur-ui';

import { StepAnswerList } from '../inputs/StepAnswerList';
import { ContributionForm } from '../stepForm/ContributionForm';
import { ProposalRef } from '../types';

import { answeredQuestions, questionNotes } from './approvals';
import { ContributionViewer } from './ContributionActLock';
import {
  ApproveContributionActions,
  ContributionApprovals,
} from './ContributionApprovals';
import { ContributionDetails } from './ContributionDetails';
import {
  contributionAccess,
  ContributionRowFooter,
} from './ContributionRowActions';

/** What the viewer did with a row of the table: opened its form, or, off its
 *  team, unlocked it. */
export interface ContributionRowState {
  editing?: boolean;
  unlocked?: boolean;
}

/** The state of each row, set in its details and read in its menu. */
export const useContributionRowStates = () => {
  const [states, setStates] = useState<Record<string, ContributionRowState>>(
    {},
  );
  return {
    stateOf: (uuid: string) => states[uuid] ?? {},
    setStateOf: (uuid: string) => (state: ContributionRowState) =>
      setStates((current) => ({ ...current, [uuid]: state })),
  };
};

interface ContributionRowDetailsProps extends Pick<
  ComponentProps<typeof ContributionDetails>,
  'requested' | 'asked'
> {
  proposal: ProposalRef;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
  viewer?: ContributionViewer | null;
  /** The contribution with the answers given in the step's form. */
  answers?: StepContributionWithAnswers;
  state: ContributionRowState;
  setState(state: ContributionRowState): void;
  /** The step's form where the page draws it otherwise. */
  renderForm?(notes: Record<string, string>): ReactNode;
  /** What the viewer may do with one approval, such as giving more time. */
  renderApprovalAction?: ComponentProps<
    typeof ContributionApprovals
  >['renderAction'];
  /** Why nothing may be changed now: the call is archived, say. */
  disabledReason?: string;
  refetch?(): void;
}

/**
 * A contribution's open row: what is asked and was said, the step's form or
 * the answers given in it, who approves it, and what the viewer may do.
 */
export const ContributionRowDetails: FC<ContributionRowDetailsProps> = ({
  proposal,
  step,
  contribution,
  viewer,
  answers,
  requested,
  asked,
  state,
  setState,
  renderForm,
  renderApprovalAction,
  disabledReason,
  refetch,
}) => {
  const { fillable } = contributionAccess({
    step,
    contribution,
    viewer,
    unlocked: state.unlocked,
  });
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  // Submitting closes the form: what was answered is shown read-only.
  const showForm = Boolean(state.editing) && hasForm && fillable;
  const unanswered = contribution.unanswered_required_count ?? 0;
  const questions = answeredQuestions(answers?.answers);
  const notes = questionNotes(contribution);
  return (
    <ContributionDetails
      step={step}
      contribution={contribution}
      requested={requested}
      asked={asked}
      fillable={fillable}
    >
      {!showForm ? (
        <StepAnswerList answers={answers?.answers} />
      ) : renderForm ? (
        renderForm(notes)
      ) : (
        <ContributionForm
          proposal={proposal}
          step={step}
          contributionUuid={contribution.uuid}
          notes={notes}
        />
      )}
      {fillable && hasForm && !showForm && unanswered > 0 && (
        <AlertItem
          variant="warning"
          type="floating"
          title={translate(
            '{count} required questions of the form are unanswered',
            { count: unanswered },
          )}
        />
      )}
      <ContributionApprovals
        contribution={contribution}
        questions={questions}
        renderAction={renderApprovalAction}
      />
      <ApproveContributionActions
        proposal={proposal}
        contribution={contribution}
        title={step.step_name}
        questions={questions}
        disabledReason={disabledReason}
        refetch={refetch}
      />
      {/* The form's own buttons stay with it; the row's other actions are
          in its menu. */}
      <ContributionRowFooter
        proposal={proposal}
        step={step}
        contribution={contribution}
        viewer={viewer}
        unlocked={state.unlocked}
        onUnlockedChange={(unlocked) => setState({ ...state, unlocked })}
        disabledReason={disabledReason}
        refetch={refetch}
        formAction={
          hasForm && (
            <BaseButton
              variant="tertiary"
              label={
                state.editing
                  ? translate('Close form')
                  : translate('Fill in form')
              }
              iconNode={<PencilSimpleIcon weight="bold" />}
              onClick={() => setState({ ...state, editing: !state.editing })}
              disabled={Boolean(disabledReason)}
              disabledReason={disabledReason}
            />
          )
        }
      />
    </ContributionDetails>
  );
};
