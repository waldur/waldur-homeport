import { useQuery } from '@tanstack/react-query';
import { chunk, groupBy } from 'es-toolkit';
import {
  BulkStepDecisionResult,
  CallWorkflowStep,
  OutcomeEnum,
  Proposal,
  proposalProtectedCallsRoundsCompleteWorkflowStepForSelection,
} from 'waldur-js-client';

import { format } from '@/core/ErrorMessageFormatter';

import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
} from '../workflow/queries';

const REVIEW_STEP = 'scientific_review';
const RESPONSE_STEP = 'response_to_reviews';

/** The most proposals one request takes (the backend's limit). */
const MAX_PER_REQUEST = 200;

export type SelectedProposal = Pick<
  Proposal,
  'uuid' | 'name' | 'round' | 'workflow_step'
>;

/** What came of a proposal; `failed` when its request itself did not go
 * through, so nothing says whether it was opened. */
export type OpenResponseResult = Omit<BulkStepDecisionResult, 'status'> & {
  status: BulkStepDecisionResult['status'] | 'failed';
};

export interface ResponseSteps {
  review: CallWorkflowStep;
  response: CallWorkflowStep;
}

/** The call's scientific review and the response that follows it, or
 * undefined for a call that does not run both on each proposal. */
export const useResponseSteps = (
  callUuid: string,
): ResponseSteps | undefined => {
  const { data: steps } = useQuery({
    queryKey: callWorkflowStepsKey(callUuid),
    queryFn: () => fetchCallWorkflowSteps(callUuid),
    staleTime: 5 * 60 * 1000,
  });
  const find = (key: string) =>
    steps?.find((step) => step.key === key && step.is_enabled);
  const review = find(REVIEW_STEP);
  const response = find(RESPONSE_STEP);
  return review && response && !review.round_scoped
    ? { review, response }
    : undefined;
};

export const isAtReview = (proposal: Pick<Proposal, 'workflow_step'>) =>
  proposal.workflow_step === REVIEW_STEP;

/**
 * Complete the review of the selected proposals and open their response,
 * due at `dueAt`. The backend takes one round and a limited number of
 * proposals at a time, so a selection may take several requests. Once one
 * has gone through, a later one that fails is reported on its proposals:
 * the earlier ones are already open.
 */
export const openResponse = async (
  callUuid: string,
  review: CallWorkflowStep,
  proposals: SelectedProposal[],
  dueAt: string,
): Promise<OpenResponseResult[]> => {
  const batches = Object.entries(
    groupBy(proposals, (proposal) => proposal.round.uuid),
  ).flatMap(([roundUuid, rows]) =>
    chunk(rows, MAX_PER_REQUEST).map((batch) => ({ roundUuid, batch })),
  );
  const results: OpenResponseResult[] = [];
  for (const { roundUuid, batch } of batches) {
    try {
      const { data } =
        await proposalProtectedCallsRoundsCompleteWorkflowStepForSelection({
          path: { uuid: callUuid, obj_uuid: roundUuid },
          body: {
            step_uuid: review.uuid,
            // The outcome that moves a proposal on comes first in every set.
            outcome: review.allowed_outcomes[0] as OutcomeEnum,
            proposal_uuids: batch.map((proposal) => proposal.uuid),
            due_at: dueAt,
          },
        });
      results.push(...data.results);
    } catch (error) {
      if (!results.length) throw error;
      results.push(
        ...batch.map((proposal) => ({
          proposal_uuid: proposal.uuid,
          proposal_name: proposal.name,
          status: 'failed' as const,
          detail: format(error),
          proposal_state: '',
          current_step_name: '',
        })),
      );
    }
  }
  return results;
};
