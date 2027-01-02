import { PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode } from 'react';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import {
  OutcomeEnum,
  Proposal,
  proposalProposalsCompleteWorkflowStep,
  ProposalWorkflowStepInstance,
  StepContributionWithAnswers,
} from 'waldur-js-client';
import { uploadingFilesReason } from 'waldur-projects';
import { useManagedMutation } from 'waldur-shell';
import {
  AccordionCard,
  AlertItem,
  BaseButton,
  EmptyState,
  useModal,
} from 'waldur-ui';

import {
  sectionOpenProps,
  useSectionOpenState,
} from '../applicationForm/sectionOpen';
import { useArchivedCallReason } from '../archivedCall';
import {
  proposalContributionsKey,
  useStepContributionAnswers,
} from '../contributions/queries';
import { isComplianceAnswerFilled } from '../stepForm/answers';
import {
  StepChecklistActions,
  stepChecklistQuery,
} from '../stepForm/StepChecklistForm';
import { proposalWorkflowStatesKey } from '../workflow/queries';
import { isKeptFromApplicant } from '../workflow/resultsPublication';

import { AwaitsResultsBadge } from './AwaitsResultsBadge';
import {
  readsInputs,
  showsStepInputs,
  stepInputsKey,
  useStepInputs,
} from './queries';
import {
  ContributionOutput,
  StepInputsError,
  StepInputsList,
} from './StepOutputs';

/** Whether a contribution carries anything to read: an answer or a comment. */
const hasContent = (contribution: StepContributionWithAnswers) =>
  Boolean(contribution.comment) ||
  (contribution.answers ?? []).some((answer) => answer.answer_display);

/** Whether a step's form, as its checklist reads, holds any stored answer. */
const hasStoredAnswers = (
  checklist:
    | { questions?: Array<{ existing_answer?: { answer_data?: unknown } }> }
    | undefined,
) =>
  (checklist?.questions ?? []).some((question) =>
    isComplianceAnswerFilled(question.existing_answer?.answer_data),
  );

/** The section of the page a response step's card is. */
export const responseSectionId = (
  step: Pick<ProposalWorkflowStepInstance, 'call_step_uuid'>,
) => `step-response-${step.call_step_uuid}`;

export interface ResponseStepCardProps {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  /** The viewer answers the step for the applicant. */
  canAnswer: boolean;
  /**
   * The viewer reads the response in the step's own form, as the applicant's
   * team does. Others read it as a contribution, once it is given.
   */
  readsForm: boolean;
  /** The form is open again on a step that is done: changes were asked for. */
  isReopened?: boolean;
  /** All the proposal's steps: whether its results are out. */
  workflowStates?: ProposalWorkflowStepInstance[];
  refetch?(): unknown;
  /** Draws the step's form, with the page's own guard against leaving it
   * with answers not saved. */
  renderForm(form: {
    canEdit: boolean;
    renderActions?(actions: StepChecklistActions): ReactNode;
  }): ReactNode;
}

/**
 * The applicant's response to what earlier steps produced -- the public part
 * of the reviews, the rapporteurs' questions -- with the form they answer it
 * in. Submitted, or lapsed, it stays on the page read-only.
 */
export const ResponseStepCard: FC<ResponseStepCardProps> = ({
  proposal,
  step,
  canAnswer,
  readsForm,
  isReopened = false,
  workflowStates,
  refetch,
  renderForm,
}) => {
  const archived = useArchivedCallReason(step);
  const openState = useSectionOpenState();
  const { data: outputs, isError } = useStepInputs(
    proposal.uuid,
    step.call_step_uuid,
  );
  const active = step.status === 'active';
  const hasInputs = readsInputs(step);
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  // A submission step answers with ``submitted``; an applicant step of
  // another outcome set with the one it offers.
  const outcome = (
    step.allowed_outcomes?.includes('submitted') ||
    !step.allowed_outcomes?.length
      ? 'submitted'
      : step.allowed_outcomes[0]
  ) as OutcomeEnum;
  // Those overseeing the call read the response as the applicant gave it.
  const { data: responses } = useStepContributionAnswers(
    proposal.uuid,
    step.call_step_uuid,
    hasForm && !readsForm && !active,
  );
  const unanswered = step.checklist_status?.unanswered_required_count ?? 0;
  const canEdit = (active || isReopened) && canAnswer;
  // A step done with nothing in its form says so, rather than only that it
  // was submitted. The applicant's form reads the same checklist the form
  // section does; the cache shares it.
  const done = step.status === 'completed' && step.outcome !== 'no_response';
  const { data: ownChecklist } = useQuery({
    ...stepChecklistQuery(proposal.uuid, step),
    enabled: hasForm && readsForm && done,
  });
  const submittedEmpty =
    hasForm &&
    done &&
    (readsForm
      ? ownChecklist !== undefined && !hasStoredAnswers(ownChecklist)
      : // Only a read that succeeded says nothing was given.
        !!responses &&
        !Object.values(responses).some(
          (response) => response.status !== 'declined' && hasContent(response),
        ));

  const { confirm } = useModal();
  const complete = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsCompleteWorkflowStep({
        path: { uuid: proposal.uuid },
        body: { step_uuid: step.uuid, outcome },
      }),
    refetch: refetch && (() => void refetch()),
    successMessage: translate('Response submitted.'),
    errorMessage: translate('Unable to submit the response.'),
    invalidateQueries: [
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
      { queryKey: proposalContributionsKey(proposal.uuid) },
      { queryKey: stepInputsKey(proposal.uuid, step.call_step_uuid) },
    ],
  });

  // The answers in the form are saved as part of submitting: typed and not
  // saved, they would otherwise be lost with the step completed.
  const submit = async (form?: StepChecklistActions) => {
    try {
      await confirm(
        translate('Submit response'),
        form
          ? translate(
              'Submit your response? The answers in the form are saved with it, and it cannot be changed afterwards.',
            )
          : translate('Submit your response? It cannot be changed afterwards.'),
      );
    } catch {
      return;
    }
    if (form) {
      await form.saveThen(() => complete.mutateAsync());
    } else {
      await complete.mutateAsync().catch(() => undefined);
    }
  };

  const submitButton = (form?: StepChecklistActions) => (
    <BaseButton
      variant="primary"
      label={translate('Submit response')}
      iconNode={<PaperPlaneTiltIcon weight="bold" />}
      onClick={() => submit(form)}
      pending={form ? form.submitting : complete.isPending}
      disabled={
        (hasForm && unanswered > 0) ||
        !!archived ||
        !!form?.unavailable ||
        !!form?.uploading
      }
      disabledReason={
        archived
          ? archived
          : form?.unavailable
            ? translate('The form could not be loaded.')
            : form?.uploading
              ? uploadingFilesReason()
              : hasForm && unanswered > 0
                ? translate('Save answers to the required questions first.')
                : undefined
      }
    />
  );
  const submits = active && canAnswer;

  if (!showsStepInputs({ data: outputs, isError })) {
    return null;
  }
  return (
    <AccordionCard
      id={responseSectionId(step)}
      title={step.step_name}
      subtitle={
        active && step.deadline
          ? translate('Respond by {date}.', {
              date: formatDateTime(step.deadline),
            })
          : step.outcome === 'no_response'
            ? translate('The step ended without a response.')
            : submittedEmpty
              ? translate('Submitted without a response')
              : step.outcome === 'submitted'
                ? translate('The response has been submitted.')
                : undefined
      }
      {...sectionOpenProps(openState, responseSectionId(step), true)}
    >
      <div className="flex flex-col gap-5">
        {hasInputs &&
          (outputs ? (
            <StepInputsList
              outputs={outputs}
              // The call team reads here what the applicant answers: what
              // the applicant does not have yet says so.
              renderNote={(input) =>
                isKeptFromApplicant(input, proposal, workflowStates) ? (
                  <AwaitsResultsBadge proposal={proposal} />
                ) : null
              }
            />
          ) : (
            <StepInputsError />
          ))}
        {!hasInputs && !hasForm && active && (
          <AlertItem
            variant="warning"
            type="floating"
            title={translate(
              'This step has no form: submitting it only confirms the step is done.',
            )}
          />
        )}
        {submittedEmpty && !canEdit ? (
          <EmptyState
            size="sm"
            message={translate('Submitted without a response')}
          />
        ) : (
          <>
            {!readsForm &&
              Object.values(responses ?? {})
                .filter((response) => response.status !== 'declined')
                .map((response) => (
                  <ContributionOutput
                    key={response.uuid}
                    contribution={response}
                  />
                ))}
            {hasForm &&
              readsForm &&
              renderForm({
                canEdit,
                renderActions: submits ? submitButton : undefined,
              })}
          </>
        )}
        {active && !canAnswer && (
          <AlertItem
            variant="info"
            type="floating"
            title={translate("The proposal's applicant submits the response.")}
          />
        )}
        {submits && !hasForm && (
          <div className="flex justify-end">{submitButton()}</div>
        )}
      </div>
    </AccordionCard>
  );
};
