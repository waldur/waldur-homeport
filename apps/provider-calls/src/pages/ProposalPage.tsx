import { ListChecksIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  proposalProposalsRetrieve,
  proposalRequestedResourcesList,
  ProviderRequestedResource,
  StepContribution,
  usersMeRetrieve,
} from 'waldur-js-client';
import { Page, PageHeader, SectionCard } from 'waldur-layout';
import {
  CallNameRow,
  CreatedByRow,
  fetchProposalWorkflowStates,
  getFieldLabel,
  isContributionListed,
  latestInstanceOfEachStep,
  ProjectDurationRow,
  ProposalBadge,
  proposalWorkflowStatesKey,
  RoundDeadlineRow,
  RoundReferenceRow,
  ScienceFieldsRow,
  SubmittedRow,
  useCallEvaluationStart,
  useCallFieldLabels,
  useProjectDuration,
  useProposalContributions,
  WorkflowTimeline,
} from 'waldur-proposals';
import {
  AccordionCard,
  Badge,
  ExternalTextLink,
  EmptyState,
  IBreadcrumbItem,
  LoadingSpinner,
  NoResult,
  Panel,
  PropertyList,
  SingleProperty,
  StepCard,
  StepNav,
  StepperLayout,
  useBreadcrumbs,
} from 'waldur-ui';

import { appCrumb, PAGE_TITLES } from '../components';
import { ContributionsTable } from '../ContributionsTable';
import { offeringTeamProposalUrl } from '../links';
import { Provider } from '../providers';
import { pageHref, useScrollToHash } from '../router';

/** The page's sections, for the "Progress" links. */
const SECTIONS = {
  work: 'team-work',
  summary: 'project-summary',
  details: 'details',
};

const PHASE_LABELS: Record<string, () => string> = {
  extension: () => translate('Extension'),
  closing: () => translate('Closing'),
};

/** Where the portal's proposal page shows a step's contributions. */
const stepSection = (step: ProposalWorkflowStepInstance) =>
  `step-contributions-${step.call_step_uuid}`;

const useMe = () =>
  useQuery({
    queryKey: ['provider-calls', 'me'],
    queryFn: async () => (await usersMeRetrieve()).data,
    staleTime: 5 * 60_000,
  });

/** What the proposal asks of the provider's offerings, one row per request. */
const useOwnRequests = (proposalUuid: string, providerUuid?: string) =>
  useQuery({
    queryKey: [
      'provider-calls',
      'proposal-requests',
      proposalUuid,
      providerUuid,
    ],
    queryFn: async () =>
      ((
        await proposalRequestedResourcesList({
          query: {
            proposal_uuid: proposalUuid,
            ...(providerUuid ? { provider_uuid: providerUuid } : {}),
            page_size: 100,
          },
        })
      ).data ?? []) as ProviderRequestedResource[],
  });

/**
 * One proposal as the provider's offering team sees it: what it asks of the
 * provider's offerings, the steps it walks, and the team's contributions,
 * which are filled in, submitted, handed on and accepted here. The rest of
 * the proposal is on the portal's page, linked.
 */
export const ProposalPage = ({
  proposalUuid,
  provider,
}: {
  proposalUuid: string;
  provider?: Provider;
}) => {
  const me = useMe();
  const proposal = useQuery({
    queryKey: ['provider-calls', 'proposal', proposalUuid],
    queryFn: async () =>
      (await proposalProposalsRetrieve({ path: { uuid: proposalUuid } })).data,
  });
  const states = useQuery({
    queryKey: proposalWorkflowStatesKey(proposalUuid),
    queryFn: () => fetchProposalWorkflowStates(proposalUuid),
  });
  const duration = useProjectDuration(proposal.data);
  const evaluationStart = useCallEvaluationStart(proposal.data?.call_uuid);
  const labels = useCallFieldLabels(proposal.data?.call_uuid);
  const contributions = useProposalContributions(proposalUuid);
  const requests = useOwnRequests(proposalUuid, provider?.uuid);
  useScrollToHash();

  const name = proposal.data?.slug || proposal.data?.name;
  const breadcrumbs = useMemo<IBreadcrumbItem[]>(
    () => [
      appCrumb(),
      {
        key: 'proposals',
        text: PAGE_TITLES.proposals(),
        to: pageHref('proposals'),
      },
      ...(name ? [{ key: 'proposal', text: name, active: true }] : []),
    ],
    [name],
  );
  useBreadcrumbs(breadcrumbs);

  const steps = useMemo(
    () => latestInstanceOfEachStep(states.data ?? []),
    [states.data],
  );
  // The contributions the backend lets this viewer read, by step: for an
  // offering team, its own offerings' slots.
  const byStep = useMemo(() => {
    const activeSteps = new Set(
      steps.filter((step) => step.status === 'active').map((step) => step.uuid),
    );
    const map = new Map<string, StepContribution[]>();
    for (const contribution of contributions.data ?? []) {
      if (
        !isContributionListed(
          contribution,
          activeSteps.has(contribution.proposal_step_uuid),
        )
      ) {
        continue;
      }
      const list = map.get(contribution.proposal_step_uuid) ?? [];
      list.push(contribution);
      map.set(contribution.proposal_step_uuid, list);
    }
    return map;
  }, [contributions.data, steps]);
  const requestsByOffering = useMemo(() => {
    const map = new Map<string, ProviderRequestedResource[]>();
    for (const row of requests.data ?? []) {
      const key = row.requested_offering?.uuid;
      if (key) {
        map.set(key, [...(map.get(key) ?? []), row]);
      }
    }
    return map;
  }, [requests.data]);

  const portalUrl = provider
    ? offeringTeamProposalUrl(provider.uuid, proposalUuid)
    : null;
  const refetch = () => {
    states.refetch();
    contributions.refetch();
  };

  if (proposal.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <LoadingSpinner />
      </div>
    );
  }
  if (!proposal.data) {
    return (
      <Page>
        <EmptyState
          title={translate('Proposal not found')}
          message={translate(
            'It does not exist, or it requests none of your offerings.',
          )}
        />
      </Page>
    );
  }

  const data = proposal.data;
  const stepsWithWork = steps.filter((step) => byStep.has(step.uuid));

  return (
    <Page>
      <PageHeader
        title={data.name}
        badge={<ProposalBadge state={data.state} />}
        description={
          provider
            ? translate(
                'You see this proposal as the offering team of {provider}: what it asks of your offerings and the steps your team works on.',
                { provider: provider.name },
              )
            : null
        }
        actions={
          portalUrl ? (
            <ExternalTextLink href={portalUrl}>
              {translate('Open the full proposal in the portal')}
            </ExternalTextLink>
          ) : null
        }
      />

      {/* The tracker the portal shows an offering's team: the call's real
          steps, each with its details. */}
      <WorkflowTimeline
        proposal={data}
        showDetails
        evaluationStart={evaluationStart}
      />

      {/* The portal's proposal page layout (SidebarLayout): the body, and a
          fixed-width side column from xl. */}
      <StepperLayout.Container className="pb-0">
        <StepperLayout.Body>
          {/* As the portal's "Details overview" (ProposalDetailsOverviewStep):
              a StepCard, its rows in two columns where there is room. */}
          <StepCard id={SECTIONS.details} title={translate('Details overview')}>
            <PropertyList
              variant="summary"
              termWidth="md"
              className="grid grid-cols-[repeat(auto-fit,minmax(max(min(380px,100%),calc((100%_-_20px)/2)),1fr))] gap-x-5 text-sm"
            >
              <CallNameRow name={data.call_name} />
              <RoundDeadlineRow round={data.round} />
              <RoundReferenceRow name={data.round?.name} />
              <ProjectDurationRow
                duration={duration}
                chosen={Boolean(data.requested_duration_months)}
              />
              <CreatedByRow proposal={data} />
              <ScienceFieldsRow proposal={data} labels={labels} />
              <SubmittedRow proposal={data} />
            </PropertyList>
          </StepCard>

          {/* As the portal's proposal page (StepContributionsSection): one
              collapsible card per step, "{step}: contributions", with the
              step's contribution cards in it. */}
          {/* Who is looking decides what is locked. */}
          {contributions.isLoading || states.isLoading || me.isLoading ? (
            <LoadingSpinner />
          ) : stepsWithWork.length === 0 ? (
            <SectionCard id={SECTIONS.work} title={translate('Contributions')}>
              <NoResult
                icon={<ListChecksIcon weight="bold" size={24} />}
                noAction
                title={translate('No work for your team yet')}
                message={translate(
                  'No step of this proposal asks anything of your team yet.',
                )}
              />
            </SectionCard>
          ) : (
            stepsWithWork.map((step) => {
              const stepContributions = byStep.get(step.uuid) ?? [];
              return (
                <AccordionCard
                  key={step.uuid}
                  id={stepSection(step)}
                  title={
                    <span className="flex flex-wrap items-center gap-2">
                      {translate('{step}: contributions', {
                        step: step.step_name,
                      })}
                      {/* A post-award step, so it does not read as evaluation. */}
                      {PHASE_LABELS[step.phase] ? (
                        <Badge variant="purple" shape="pill">
                          {PHASE_LABELS[step.phase]()}
                        </Badge>
                      ) : null}
                    </span>
                  }
                  // The step's deadline, once: it is every row's.
                  subtitle={
                    step.deadline
                      ? translate('Due {date}', {
                          date: formatDate(step.deadline),
                        })
                      : undefined
                  }
                  defaultOpen
                  // The table starts right under the header's line.
                  bodyClassName="pt-0"
                >
                  <ContributionsTable
                    rows={stepContributions}
                    requestsByOffering={requestsByOffering}
                    proposal={data}
                    step={step}
                    viewer={me.data}
                    refetch={refetch}
                  />
                </AccordionCard>
              );
            })
          )}

          {/* As the portal's proposal page (ProjectDetailsSummary): the
              applicant's project, its fields labelled. */}
          <AccordionCard
            id={SECTIONS.summary}
            title={translate('Project details')}
            subtitle={translate(
              'Basic information about the research project.',
            )}
            defaultOpen
          >
            <SingleProperty
              label={getFieldLabel('project_summary', labels)}
              value={data.project_summary}
            />
          </AccordionCard>
        </StepperLayout.Body>

        <StepperLayout.Aside>
          {/* The portal's "Progress" side nav (its form sidebars): a link to
              each section of the main column, the one in view barred. */}
          <Panel title={translate('Progress')} cardBordered>
            <StepNav
              hideStatusIcons
              container="[data-slot=shell-scroll]"
              steps={[
                { id: SECTIONS.details, label: translate('Details overview') },
                ...(stepsWithWork.length
                  ? stepsWithWork.map((step) => ({
                      id: stepSection(step),
                      label: translate('{step}: contributions', {
                        step: step.step_name,
                      }),
                    }))
                  : [{ id: SECTIONS.work, label: translate('Contributions') }]),
                { id: SECTIONS.summary, label: translate('Project details') },
              ]}
            />
          </Panel>
        </StepperLayout.Aside>
      </StepperLayout.Container>
    </Page>
  );
};
