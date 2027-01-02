import { FC } from 'react';
import { ProposalWorkflowStepInstance } from 'waldur-js-client';

import {
  EarlierReport,
  isResponseStep,
  ResponseStepCard,
  showsStepInputs,
  StepInputsError,
  StepInputsList,
  useStepInputs,
} from 'waldur-proposals';
import { AccordionCard } from 'waldur-ui';

import { translate } from '@/i18n';
import { Proposal } from '@/proposals/types';

import { runPartUnlocked } from '../postAward';
import { sectionOpenProps, useSectionOpenState } from '../sectionOpen';
import { StepChecklistSection } from '../StepChecklistSection';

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
 * The applicant's response, as waldur-proposals draws it, with the portal's
 * form: its rich text, and its leave-page guard. The author answers it here;
 * changes asked in an extension request or final report reopen its form.
 */
const PortalResponseStepCard: FC<StepCardProps> = ({
  proposal,
  step,
  isApplicant,
  workflowStates,
  refetch,
}) => (
  <ResponseStepCard
    proposal={proposal}
    step={step}
    canAnswer={isApplicant}
    readsForm={isApplicant}
    isReopened={Boolean(step.run_uuid) && runPartUnlocked(proposal, 'run_form')}
    workflowStates={workflowStates}
    refetch={refetch}
    renderForm={(form) => (
      <StepChecklistSection
        proposal={proposal}
        step={step}
        refetch={refetch}
        embedded
        guardUnsaved
        {...form}
      />
    )}
  />
);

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
        <PortalResponseStepCard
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
