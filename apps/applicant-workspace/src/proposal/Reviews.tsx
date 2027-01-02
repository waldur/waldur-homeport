import { useQuery } from '@tanstack/react-query';
import { UnsavedChangesGuard } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, ProposalWorkflowStepInstance } from 'waldur-js-client';
import {
  ContributionFormFrame,
  fetchProposalWorkflowStates,
  isResponseStep,
  proposalWorkflowStatesKey,
  ReleasedReportBody,
  ResponseStepCard,
  sectionOpenProps,
  StepChecklistForm,
  stepsShowingInputs,
  useReleasedReports,
  useSectionOpenState,
} from 'waldur-proposals';
import { AccordionCard, AlertItem } from 'waldur-ui';

import { block } from '../router';

export const RELEASED_REPORTS_SECTION_ID = 'step-released-reports';

/**
 * The steps of the evaluation the applicant responds in, from when they
 * start. Those of an extension or a final report are done in the portal.
 */
export const useResponseSteps = (proposal: Proposal) => {
  const { data: steps } = useQuery({
    queryKey: proposalWorkflowStatesKey(proposal.uuid),
    queryFn: () => fetchProposalWorkflowStates(proposal.uuid),
  });
  return {
    steps,
    responseSteps: stepsShowingInputs(steps).filter(
      (step) => isResponseStep(step) && !step.run_uuid,
    ),
  };
};

/** What the reviews say, and the applicant's response to it. */
export const ResponseCard = ({
  proposal,
  step,
  steps,
  isAuthor,
  canAnswer,
  refetch,
}: {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  steps: ProposalWorkflowStepInstance[] | undefined;
  /** Whose response it is: the others read what was given. */
  isAuthor: boolean;
  canAnswer: boolean;
  refetch(): unknown;
}) => (
  <ResponseStepCard
    proposal={proposal}
    step={step}
    canAnswer={canAnswer}
    readsForm={isAuthor}
    workflowStates={steps}
    refetch={refetch}
    renderForm={(form) => (
      <StepChecklistForm
        proposalUuid={proposal.uuid}
        step={step}
        refetch={() => void refetch()}
        saveLabel={translate('Save answers')}
        renderFrame={({ children, badgeStatus }) => (
          <ContributionFormFrame step={step} badgeStatus={badgeStatus}>
            {children}
          </ContributionFormFrame>
        )}
        unsavedGuard={<UnsavedChangesGuard block={block} warnOnUnload />}
        {...form}
      />
    )}
  />
);

/** The reports the call released to the applicant, if any. */
export const ReleasedReportsCard = ({ proposal }: { proposal: Proposal }) => {
  const openState = useSectionOpenState();
  const { data: reports, isError } = useReleasedReports(proposal.uuid);
  if (!isError && !reports?.length) return null;
  return (
    <AccordionCard
      id={RELEASED_REPORTS_SECTION_ID}
      title={translate('Feedback')}
      subtitle={translate(
        'What the call released to you, such as the consolidated report or final feedback.',
      )}
      {...sectionOpenProps(openState, RELEASED_REPORTS_SECTION_ID, true)}
    >
      <div className="flex flex-col gap-5">
        {isError ? (
          <AlertItem
            variant="error"
            type="floating"
            title={translate('Unable to load the released reports.')}
          />
        ) : null}
        {reports?.map((report) => (
          <ReleasedReportBody
            key={report.call_step_uuid}
            proposal={proposal}
            report={report}
          />
        ))}
      </div>
    </AccordionCard>
  );
};
