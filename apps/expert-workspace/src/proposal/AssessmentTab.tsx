import { useQueries } from '@tanstack/react-query';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, ProposalWorkflowStepInstance } from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import {
  isResponseStep,
  readsInputs,
  ReleasedReportBody,
  showsStepInputs,
  StepInputsError,
  StepInputsList,
  stepInputsQuery,
  stepsShowingInputs,
  useReleasedReports,
  useStepInputs,
} from 'waldur-proposals';
import { EmptyState, LoadingSpinner } from 'waldur-ui';

import { useWorkflowStates } from './queries';

/**
 * What the earlier steps a step reads produced: the technical assessment,
 * other experts' reports. Nothing when the backend refuses the user the
 * step's inputs, as it does whoever holds no work on the step.
 */
const StepInputsBlock = ({
  proposal,
  step,
}: {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
}) => {
  const { data, isError, isLoading } = useStepInputs(
    proposal.uuid,
    step.call_step_uuid,
  );
  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (!showsStepInputs({ data, isError })) {
    return null;
  }
  return (
    <section
      aria-label={translate('{step}: inputs', { step: step.step_name })}
      className="flex flex-col gap-3"
    >
      <h5 className="mb-0">
        {translate('{step}: inputs', { step: step.step_name })}
      </h5>
      {data ? <StepInputsList outputs={data} /> : <StepInputsError />}
    </section>
  );
};

/**
 * The outputs of earlier steps the workflow releases to the user's steps
 * (`step_inputs`), and the reports released to the applicant
 * (`released_reports`).
 */
export const AssessmentTab = ({ proposal }: { proposal: Proposal }) => {
  const states = useWorkflowStates(proposal.uuid);
  const reports = useReleasedReports(proposal.uuid);
  // The applicant's steps are theirs to answer; an expert reads the rest. The
  // report on an earlier proposal stands beside the form (ReportPanel).
  const steps = stepsShowingInputs(states.data).filter(
    (step) => !isResponseStep(step) && readsInputs(step),
  );
  // Whether any step's inputs are on the tab: the backend refuses the
  // inputs of a step the user holds no work on, and a tab of refused steps
  // only is as empty as one with no step. The blocks below read the same
  // queries from the cache. A string, so the result is stable across
  // renders (see useQueries' combine).
  const inputs = useQueries({
    queries: steps.map((step) =>
      stepInputsQuery(proposal.uuid, step.call_step_uuid),
    ),
    combine: (results) =>
      results.some((result) => result.isLoading)
        ? 'loading'
        : results.some((result) =>
              showsStepInputs({ data: result.data, isError: result.isError }),
            )
          ? 'shown'
          : 'none',
  });
  return (
    <QueryState
      query={{
        isLoading:
          states.isLoading || reports.isLoading || inputs === 'loading',
        isError: states.isLoadingError,
        refetch: () => Promise.all([states.refetch(), reports.refetch()]),
      }}
      errorTitle={translate('Could not load the earlier steps')}
      isEmpty={inputs === 'none' && !reports.data?.length && !reports.isError}
      empty={
        <EmptyState
          size="sm"
          message={translate(
            'Nothing from the earlier steps is released to you yet.',
          )}
        />
      }
    >
      {() => (
        <div className="flex flex-col gap-6">
          {steps.map((step) => (
            <StepInputsBlock key={step.uuid} proposal={proposal} step={step} />
          ))}
          {reports.isError ? (
            <EmptyState
              size="sm"
              message={translate('Unable to load the released reports.')}
            />
          ) : (
            (reports.data ?? []).map((report) => (
              <ReleasedReportBody
                key={report.call_step_uuid}
                proposal={proposal}
                report={report}
              />
            ))
          )}
        </div>
      )}
    </QueryState>
  );
};
