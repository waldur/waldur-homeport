import { ProposalWorkflowStepInstance } from 'waldur-js-client';

import { Proposal } from '../types';
import { isAllocationDecisionStep } from '../workflow/constants';
import { activeStepsOf } from '../workflow/stages';

type ProposalDecision = Pick<Proposal, 'state' | 'decision_held'>;

/**
 * Whether the proposal's decision has been released to the applicant. Mirrors
 * the backend's `Proposal.results_released`: the proposal is decided, or its
 * allocation decision is taken, and it is not held for the round's
 * publication.
 */
export const resultsReleased = (
  proposal: ProposalDecision,
  steps: ProposalWorkflowStepInstance[] | undefined,
): boolean =>
  proposal.decision_held !== true &&
  (proposal.state === 'accepted' ||
    proposal.state === 'rejected' ||
    (steps ?? []).some(
      (step) =>
        isAllocationDecisionStep(step) &&
        (step.status === 'completed' || step.status === 'expired'),
    ));

/**
 * Whether the applicant does not yet know how `step` ended: the call shows it
 * at results publication and the results are not out.
 */
export const awaitsResults = (
  step: Pick<ProposalWorkflowStepInstance, 'applicant_visibility_timing'>,
  proposal: ProposalDecision,
  steps: ProposalWorkflowStepInstance[] | undefined,
): boolean =>
  step.applicant_visibility_timing === 'at_results_publication' &&
  !resultsReleased(proposal, steps);

const isOver = (step: Pick<ProposalWorkflowStepInstance, 'status'>) =>
  step.status === 'completed' || step.status === 'expired';

/**
 * Whether `step` is done and the applicant does not know it yet. Never true of
 * the applicant's own payload, which has such a step still under way.
 */
export const isKeptFromApplicant = (
  step: Pick<
    ProposalWorkflowStepInstance,
    'applicant_visibility_timing' | 'status'
  >,
  proposal: ProposalDecision,
  steps: ProposalWorkflowStepInstance[] | undefined,
): boolean => isOver(step) && awaitsResults(step, proposal, steps);

/** A step as the applicant's payload has it until the results are out. */
const asUnderWay = (
  step: ProposalWorkflowStepInstance,
): ProposalWorkflowStepInstance => ({
  ...step,
  status: 'active',
  outcome: null,
  outcome_reason: '',
  rejection_reason: null,
  completed_at: null,
  completed_by: null,
  released_at: null,
});

/**
 * The proposal's steps as the applicant is to read them, from either payload:
 * - a decision held for the round's publication, and a finished step the call
 *   shows at results publication, are still under way. The backend sends the
 *   applicant the steps this way already; the call team's are rebuilt to match;
 * - a step waiting for the results names no due date: it may be long done, and
 *   its date past;
 * - on a canceled proposal the results never come. Withdrawing it skipped
 *   every unfinished step, so one still waiting for the results goes too.
 */
export const asApplicantReads = (
  steps: ProposalWorkflowStepInstance[],
  proposal: ProposalDecision,
): ProposalWorkflowStepInstance[] =>
  steps.flatMap((step) => {
    if (
      (isOver(step) || step.status === 'active') &&
      awaitsResults(step, proposal, steps)
    ) {
      return proposal.state === 'canceled'
        ? []
        : [{ ...asUnderWay(step), deadline: null }];
    }
    return proposal.decision_held === true && isAllocationDecisionStep(step)
      ? [asUnderWay(step)]
      : [step];
  });

/**
 * Where the proposal stands to the applicant: the first step under way, one
 * waiting for the results giving way to any other -- it may be done, while
 * the other is the one running, perhaps waiting on the applicant.
 */
export const applicantCurrentStep = (
  steps: ProposalWorkflowStepInstance[] | undefined,
  proposal: ProposalDecision,
): ProposalWorkflowStepInstance | undefined => {
  const active = activeStepsOf(asApplicantReads(steps ?? [], proposal));
  return (
    active.find((step) => !awaitsResults(step, proposal, steps)) ?? active[0]
  );
};
