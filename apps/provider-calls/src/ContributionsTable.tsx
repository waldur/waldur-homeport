import {
  ProposalWorkflowStepInstance,
  ProviderRequestedResource,
  StepContribution,
} from 'waldur-js-client';
import {
  ContributionRowActions,
  ContributionRowDetails,
  useContributionRowStates,
  useStepContributionAnswers,
  ContributionViewer,
  ProposalRef,
  StepContributionsTable,
} from 'waldur-proposals';

interface RowContext {
  proposal: ProposalRef;
  step: ProposalWorkflowStepInstance;
  viewer?: ContributionViewer | null;
  refetch(): void;
}

/** A step's contributions as the portal's proposal page lists them. */
export const ContributionsTable = ({
  rows,
  requestsByOffering,
  proposal,
  step,
  viewer,
  refetch,
}: RowContext & {
  rows: StepContribution[];
  requestsByOffering: Map<string, ProviderRequestedResource[]>;
}) => {
  const { stateOf, setStateOf } = useContributionRowStates();
  const { data: answers } = useStepContributionAnswers(
    proposal.uuid,
    step.call_step_uuid,
    Boolean(step.checklist_status?.has_checklist),
  );
  return (
    <StepContributionsTable
      contributions={rows}
      step={step}
      renderDetails={(row) => (
        <ContributionRowDetails
          proposal={proposal}
          step={step}
          contribution={row}
          viewer={viewer}
          answers={answers?.[row.uuid]}
          requested={
            row.requested_offering_uuid
              ? requestsByOffering.get(row.requested_offering_uuid)
              : undefined
          }
          state={stateOf(row.uuid)}
          setState={setStateOf(row.uuid)}
          refetch={refetch}
        />
      )}
      renderActions={(row) => (
        <ContributionRowActions
          proposal={proposal}
          step={step}
          contribution={row}
          viewer={viewer}
          unlocked={stateOf(row.uuid).unlocked}
          refetch={refetch}
        />
      )}
    />
  );
};
