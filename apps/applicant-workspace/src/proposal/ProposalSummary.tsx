import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import {
  actsForApplicant,
  AllocationDecisionComment,
  asCostRow,
  AWARDED_RESOURCES_SECTION_ID,
  AwardResponseActions,
  canWithdrawProposal,
  COMPLIANCE_STEP,
  ComplianceSummary,
  ProjectDetailsSummary,
  ProposalCostTotal,
  ProposalOverviewCard,
  ResourceRequestsSummary,
  responseSectionId,
  SectionOpenProvider,
  sectionOpenProps,
  SubmittedRow,
  useCallFixedDuration,
  useOpenFromRail,
  useProposalResourceRows,
  useReleasedReports,
  useShowsComplianceSection,
  WithdrawProposalAction,
} from 'waldur-proposals';
import { AccordionCard, Panel, StepNav, StepperLayout } from 'waldur-ui';

import { APPLICANT_WORKSPACE_QUERY_KEY, useProposalViewer } from '../queries';

import { AwardCard, useReleasedAward } from './Award';
import { ProposalTeam } from './ProposalTeam';
import {
  RELEASED_REPORTS_SECTION_ID,
  ReleasedReportsCard,
  ResponseCard,
  useResponseSteps,
} from './Reviews';
import { SCROLL_PANE, useProposalSettings } from './settings';

/** A proposal submitted: what was asked for and by whom, the response to its
 * reviews, and once it is decided what was awarded, with the answer to it. */
export const ProposalSummary = ({
  proposal,
  refetch,
}: {
  proposal: Proposal;
  refetch(): unknown;
}) => {
  const queryClient = useQueryClient();
  const { viewer } = useProposalViewer();
  const {
    comparison,
    awarded,
    awardRows,
    isLoading: isAwardLoading,
    isShown: showsAward,
  } = useReleasedAward(proposal);
  const { steps, responseSteps } = useResponseSteps(proposal);
  const reports = useReleasedReports(proposal.uuid);
  const showsReports = reports.isError || Boolean(reports.data?.length);
  const canAnswer = actsForApplicant(viewer, proposal);
  // The API keeps a response per person and takes the one of whoever submits,
  // so two managers would overwrite each other: the author gives it, as in
  // the portal.
  const isAuthor = Boolean(viewer) && viewer.uuid === proposal.created_by_uuid;
  // What waits for the user changes with their answer too.
  const reload = () =>
    Promise.all([
      refetch(),
      queryClient.invalidateQueries({
        queryKey: [APPLICANT_WORKSPACE_QUERY_KEY, 'tasks'],
      }),
    ]).then(() => undefined);
  const { scienceDomainsEnabled, presentation } = useProposalSettings();
  const hasForm = useShowsComplianceSection(proposal);
  const { data: resourceRows } = useProposalResourceRows(proposal.uuid);
  const fixedDurationDays = useCallFixedDuration(proposal.call_uuid);

  const [opened, setOpened] = useState<Record<string, boolean>>({
    'step-general': true,
    'step-project': true,
    [AWARDED_RESOURCES_SECTION_ID]: true,
  });
  const openState = useMemo(
    () => ({
      // A response or a report is there to be read: open until folded.
      isOpen: (id: string) =>
        opened[id] ??
        (id.startsWith('step-response-') || id === RELEASED_REPORTS_SECTION_ID),
      setOpen: (id: string, open: boolean) =>
        setOpened((current) => ({ ...current, [id]: open })),
    }),
    [opened],
  );
  const openSection = useCallback(
    (id: string) => setOpened((current) => ({ ...current, [id]: true })),
    [],
  );
  const openFromRail = useOpenFromRail(
    openState.isOpen,
    openSection,
    SCROLL_PANE,
  );

  const answer = (
    <AwardResponseActions
      proposal={proposal}
      canAnswer={canAnswer}
      refetch={reload}
      awardRows={awardRows}
    />
  );

  return (
    <SectionOpenProvider value={openState}>
      <StepperLayout.Container className="pb-0">
        <StepperLayout.Body>
          {proposal.state === 'rejected' ? (
            <AllocationDecisionComment proposalUuid={proposal.uuid} />
          ) : null}
          {showsAward ? (
            <AwardCard
              proposal={proposal}
              comparison={comparison}
              // Not before what is answered can be read.
              answer={comparison.awards.isError ? null : answer}
            />
          ) : isAwardLoading ? null : (
            answer
          )}
          {responseSteps.map((step) => (
            <ResponseCard
              key={step.uuid}
              proposal={proposal}
              step={step}
              steps={steps}
              isAuthor={isAuthor}
              canAnswer={isAuthor && canAnswer}
              refetch={reload}
            />
          ))}
          <ReleasedReportsCard proposal={proposal} />
          <ProposalOverviewCard id="step-general" proposal={proposal}>
            {proposal.submitted_at ? (
              <SubmittedRow proposal={proposal} />
            ) : null}
          </ProposalOverviewCard>
          <ProjectDetailsSummary
            proposal={proposal}
            onTeam
            scienceDomainsEnabled={scienceDomainsEnabled}
          />
          {hasForm ? (
            <ComplianceSummary
              proposal={proposal}
              callVocabulary={presentation.callVocabulary}
            />
          ) : null}
          <ResourceRequestsSummary proposal={proposal} awardRows={awardRows} />
          <AccordionCard
            id="step-team"
            title={translate('Project team')}
            subtitle={translate('Team members and their roles in the project.')}
            {...sectionOpenProps(openState, 'step-team', false)}
          >
            <ProposalTeam proposal={proposal} />
          </AccordionCard>
        </StepperLayout.Body>
        <StepperLayout.Aside>
          <Panel
            title={translate('On this page')}
            cardBordered
            className="mb-4"
          >
            <StepNav
              hideStatusIcons
              container={SCROLL_PANE}
              onSelect={openFromRail}
              steps={[
                ...(showsAward
                  ? [
                      {
                        id: AWARDED_RESOURCES_SECTION_ID,
                        label: translate('Awarded resources'),
                      },
                    ]
                  : []),
                ...responseSteps.map((step) => ({
                  id: responseSectionId(step),
                  label: step.step_name,
                })),
                ...(showsReports
                  ? [
                      {
                        id: RELEASED_REPORTS_SECTION_ID,
                        label: translate('Feedback'),
                      },
                    ]
                  : []),
                { id: 'step-general', label: translate('Details overview') },
                { id: 'step-project', label: translate('Project details') },
                ...(hasForm
                  ? [
                      {
                        id: COMPLIANCE_STEP,
                        label: translate('Application form'),
                      },
                    ]
                  : []),
                {
                  id: 'step-resource-requests',
                  label: translate('Resource requests'),
                },
                { id: 'step-team', label: translate('Project team') },
              ]}
            />
          </Panel>
          <ProposalCostTotal
            // Once awarded, what the award costs, less what was declined of it.
            rows={
              awarded.length
                ? awarded
                    .filter((item) => item.applicant_response !== 'declined')
                    .map(asCostRow)
                : (resourceRows ?? [])
            }
            fixedDurationDays={fixedDurationDays}
            chosenDurationMonths={
              proposal.awarded_duration_months ??
              proposal.requested_duration_months
            }
            title={
              awarded.length ? translate('Summary of the award') : undefined
            }
            panel
          />
          <WithdrawProposalAction
            proposal={proposal}
            canWithdraw={canWithdrawProposal(viewer, proposal)}
            refetch={reload}
          />
        </StepperLayout.Aside>
      </StepperLayout.Container>
    </SectionOpenProvider>
  );
};
