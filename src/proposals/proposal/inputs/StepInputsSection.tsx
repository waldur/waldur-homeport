import { PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  OutcomeEnum,
  proposalProposalsCompleteWorkflowStep,
  ProposalWorkflowStepInstance,
  StepContributionWithAnswers,
} from 'waldur-js-client';

import { uploadingFilesReason } from 'waldur-projects';
import {
  AwaitsResultsBadge,
  ContributionOutput,
  EarlierReport,
  isResponseStep,
  readsInputs,
  showsStepInputs,
  StepInputsError,
  StepInputsList,
  stepInputsKey,
  useStepInputs,
} from 'waldur-proposals';
import { AccordionCard, AlertItem, BaseButton, EmptyState } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useArchivedCallReason } from '@/proposals/archivedCall';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

import {
  proposalContributionsKey,
  useStepContributionAnswers,
} from '../contributions/queries';
import { isComplianceAnswerFilled } from '../create/complianceUtils';
import { runPartUnlocked } from '../postAward';
import { isKeptFromApplicant } from '../resultsPublication';
import { sectionOpenProps, useSectionOpenState } from '../sectionOpen';
import {
  StepChecklistActions,
  StepChecklistSection,
  stepChecklistQuery,
} from '../StepChecklistSection';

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

interface StepCardProps {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  /** The proposal's author, who submits an applicant step. */
  isApplicant: boolean;
  /** All the proposal's steps: whether its results are out. */
  workflowStates?: ProposalWorkflowStepInstance[];
  refetch?(): void;
}

/**
 * The applicant's response to what earlier steps produced -- the public part
 * of the reviews, the rapporteurs' questions -- with the form they answer it
 * in. Submitted, or lapsed, it stays on the page read-only.
 */
const ResponseStepCard: FC<StepCardProps> = ({
  proposal,
  step,
  isApplicant,
  workflowStates,
  refetch,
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
    hasForm && !isApplicant && !active,
  );
  const unanswered = step.checklist_status?.unanswered_required_count ?? 0;
  const canEdit =
    (active ||
      // Changes asked in an extension request or final report reopen its
      // form to the team.
      (Boolean(step.run_uuid) && runPartUnlocked(proposal, 'run_form'))) &&
    isApplicant;
  // A step done with nothing in its form says so, rather than only that it
  // was submitted. The applicant's form reads the same checklist the form
  // section does; the cache shares it.
  const done = step.status === 'completed' && step.outcome !== 'no_response';
  const { data: ownChecklist } = useQuery({
    ...stepChecklistQuery(proposal.uuid, step),
    enabled: hasForm && isApplicant && done,
  });
  const submittedEmpty =
    hasForm &&
    done &&
    (isApplicant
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
    refetch,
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
  const submits = active && isApplicant;

  if (!showsStepInputs({ data: outputs, isError })) {
    return null;
  }
  return (
    <AccordionCard
      id={`step-response-${step.call_step_uuid}`}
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
      {...sectionOpenProps(
        openState,
        `step-response-${step.call_step_uuid}`,
        true,
      )}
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
            {!isApplicant &&
              Object.values(responses ?? {})
                .filter((response) => response.status !== 'declined')
                .map((response) => (
                  <ContributionOutput
                    key={response.uuid}
                    contribution={response}
                  />
                ))}
            {hasForm && isApplicant && (
              <StepChecklistSection
                proposal={proposal}
                step={step}
                canEdit={canEdit}
                refetch={refetch}
                embedded
                guardUnsaved
                renderActions={submits ? submitButton : undefined}
              />
            )}
          </>
        )}
        {active && !isApplicant && (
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

/** What the step's contributors and completer read of earlier steps. */
const EvaluatorInputsCard: FC<StepCardProps> = ({ proposal, step }) => {
  const openState = useSectionOpenState();
  const { data: outputs, isError } = useStepInputs(
    proposal.uuid,
    step.call_step_uuid,
  );
  if (!showsStepInputs({ data: outputs, isError })) {
    return null;
  }
  return (
    <AccordionCard
      id={`step-inputs-${step.call_step_uuid}`}
      title={translate('{step}: inputs', { step: step.step_name })}
      subtitle={translate(
        'What the earlier steps this step reads produced for this proposal.',
      )}
      // A step done is kept for reference, folded.
      {...sectionOpenProps(
        openState,
        `step-inputs-${step.call_step_uuid}`,
        step.status === 'active',
      )}
    >
      <div className="flex flex-col gap-5">
        <EarlierReport proposalUuid={proposal.uuid} step={step} />
        {outputs ? <StepInputsList outputs={outputs} /> : <StepInputsError />}
      </div>
    </AccordionCard>
  );
};

interface StepInputsSectionProps {
  proposal: Proposal;
  steps: ProposalWorkflowStepInstance[];
  isApplicant: boolean;
  /** All the proposal's steps: whether its results are out. */
  workflowStates?: ProposalWorkflowStepInstance[];
  refetch?(): void;
}

/**
 * Earlier steps' outputs on the steps that read them: the applicant's
 * response to reviews, and the inputs of the step running now for those who
 * hold its work. The backend decides who reads what; a step the viewer has
 * no work on shows nothing.
 */
export const StepInputsSection: FC<StepInputsSectionProps> = ({
  proposal,
  steps,
  isApplicant,
  workflowStates,
  refetch,
}) => (
  <>
    {steps.map((step) =>
      isResponseStep(step) ? (
        <ResponseStepCard
          key={step.uuid}
          proposal={proposal}
          step={step}
          isApplicant={isApplicant}
          workflowStates={workflowStates}
          refetch={refetch}
        />
      ) : (
        <EvaluatorInputsCard
          key={step.uuid}
          proposal={proposal}
          step={step}
          isApplicant={isApplicant}
        />
      ),
    )}
  </>
);
