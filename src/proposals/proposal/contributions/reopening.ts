import {
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';

import { Proposal } from '@/proposals/types';
import { stageStillOpen } from '@/proposals/workflow/stages';

/**
 * How submitted work of a step may still be reopened, as the backend decides
 * it: `running` with the step, which runs or, its stage not over, runs again;
 * `revision` where the proposal has moved on, the step staying completed,
 * until the allocation decision is made or held. Null when it may not.
 * One of an offering's several assessments that does not stand decides
 * nothing, so it never makes a completed step run again.
 */
export const reopeningMode = (
  proposal: Pick<
    Proposal,
    'state' | 'awaiting_manual_advance' | 'workflow_step'
  >,
  step: ProposalWorkflowStepInstance,
  steps: ProposalWorkflowStepInstance[],
  stands = true,
): 'running' | 'revision' | null => {
  if (proposal.state !== 'in_review') return null;
  if (step.status === 'active') return 'running';
  if (step.status !== 'completed') return null;
  if (
    stageStillOpen(
      step,
      steps,
      !!proposal.awaiting_manual_advance,
      proposal.workflow_step,
    )
  ) {
    return stands ? 'running' : null;
  }
  const decided = steps.some(
    (other) =>
      other.is_allocation_decision &&
      !other.run_uuid &&
      ['completed', 'expired'].includes(other.status),
  );
  return step.run_uuid || decided ? null : 'revision';
};

/** The review's slot in its step, which says where it may be reopened. */
export const contributionOfReview = (
  contributions: StepContribution[] | undefined,
  reviewUuid: string,
) => contributions?.find((item) => item.review_uuid === reviewUuid);
