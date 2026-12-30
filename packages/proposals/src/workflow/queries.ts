import { useQuery } from '@tanstack/react-query';
import {
  CallWorkflowStep,
  proposalProposalsWorkflowStatesList,
  proposalProtectedCallsWorkflowStepKindsList,
  proposalProtectedCallsWorkflowStepsList,
  proposalPublicCallsRetrieve,
  ProposalWorkflowStepInstance,
  StepKind,
} from 'waldur-js-client';

import { publicCallKey } from '../facts/projectDuration';

export const proposalWorkflowStatesKey = (proposalUuid: string) =>
  ['proposalWorkflowStates', proposalUuid] as const;

/**
 * The latest instance of each call step, in the order given. A step of an
 * extension runs once per extension request; the page follows the latest
 * run, and the runs' history is listed on their own.
 */
export const latestInstanceOfEachStep = (
  steps: ProposalWorkflowStepInstance[],
): ProposalWorkflowStepInstance[] => {
  const last = new Map<string, number>();
  steps.forEach((step, index) => {
    if (step.run_uuid) last.set(step.call_step_uuid, index);
  });
  return steps.filter(
    (step, index) => !step.run_uuid || last.get(step.call_step_uuid) === index,
  );
};

export const fetchProposalWorkflowStates = (
  proposalUuid: string,
): Promise<ProposalWorkflowStepInstance[]> =>
  proposalProposalsWorkflowStatesList({
    path: { uuid: proposalUuid },
  }).then((r) => latestInstanceOfEachStep(r.data ?? []));

export const CALL_WORKFLOW_STEPS_KEY = 'callWorkflowSteps';

export const callWorkflowStepsKey = (callUuid: string) =>
  [CALL_WORKFLOW_STEPS_KEY, callUuid] as const;

export const fetchCallWorkflowSteps = (
  callUuid: string,
): Promise<CallWorkflowStep[]> =>
  proposalProtectedCallsWorkflowStepsList({
    path: { uuid: callUuid },
  }).then((r) => r.data ?? []);

const workflowStepKindsKey = ['workflowStepKinds'] as const;

/**
 * The kinds call steps are made of: their outcome sets, default completer and
 * the fields that configure them. Defined in the backend's code, so they do
 * not change while the page is open -- one fetch serves the whole screen.
 */
export const useWorkflowStepKinds = () =>
  useQuery<StepKind[]>({
    queryKey: workflowStepKindsKey,
    queryFn: () =>
      proposalProtectedCallsWorkflowStepKindsList().then((r) => r.data ?? []),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

const EVALUATION_START_FIELDS = ['evaluation_start'] as const;

/** When the call starts evaluating: at once, or at the round's cut-off. */
export const useCallEvaluationStart = (callUuid?: string) => {
  const { data } = useQuery({
    queryKey: publicCallKey(callUuid, EVALUATION_START_FIELDS),
    queryFn: () =>
      proposalPublicCallsRetrieve({
        path: { uuid: callUuid },
        query: { field: EVALUATION_START_FIELDS },
      }).then((response) => response.data),
    enabled: Boolean(callUuid),
    refetchOnWindowFocus: false,
  });
  return data?.evaluation_start;
};
