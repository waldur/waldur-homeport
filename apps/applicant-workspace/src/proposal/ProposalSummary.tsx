import { useCallback, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import {
  COMPLIANCE_STEP,
  ComplianceSummary,
  ProjectDetailsSummary,
  ProposalCostTotal,
  ProposalOverviewCard,
  ResourceRequestsSummary,
  SectionOpenProvider,
  sectionOpenProps,
  SubmittedRow,
  useCallFixedDuration,
  useOpenFromRail,
  useProposalResourceRows,
  useShowsComplianceSection,
} from 'waldur-proposals';
import { AccordionCard, Panel, StepNav, StepperLayout } from 'waldur-ui';

import { ProposalTeam } from './ProposalTeam';
import { SCROLL_PANE, useProposalSettings } from './settings';

/** A proposal nobody types in: what was asked for, and by whom. */
export const ProposalSummary = ({ proposal }: { proposal: Proposal }) => {
  const { scienceDomainsEnabled, presentation } = useProposalSettings();
  const hasForm = useShowsComplianceSection(proposal);
  const { data: resourceRows } = useProposalResourceRows(proposal.uuid);
  const fixedDurationDays = useCallFixedDuration(proposal.call_uuid);

  const [opened, setOpened] = useState<Record<string, boolean>>({
    'step-general': true,
    'step-project': true,
  });
  const openState = useMemo(
    () => ({
      isOpen: (id: string) => Boolean(opened[id]),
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

  return (
    <SectionOpenProvider value={openState}>
      <StepperLayout.Container className="pb-0">
        <StepperLayout.Body>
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
          <ResourceRequestsSummary proposal={proposal} />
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
          {/* Not once awarded: the award, in the portal, may differ. */}
          {proposal.state === 'accepted' ? null : (
            <ProposalCostTotal
              rows={resourceRows ?? []}
              fixedDurationDays={fixedDurationDays}
              chosenDurationMonths={proposal.requested_duration_months}
              panel
            />
          )}
        </StepperLayout.Aside>
      </StepperLayout.Container>
    </SectionOpenProvider>
  );
};
