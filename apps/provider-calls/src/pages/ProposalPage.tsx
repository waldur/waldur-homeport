import { ListChecksIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { CSSProperties, useMemo } from 'react';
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
  fetchProposalWorkflowStates,
  latestInstanceOfEachStep,
  proposalWorkflowStatesKey,
  useProposalContributions,
} from 'waldur-proposals';
import {
  AccordionCard,
  Badge,
  ExternalTextLink,
  formatDateValue,
  EmptyState,
  IBreadcrumbItem,
  LoadingSpinner,
  NoResult,
  Panel,
  PropertyList,
  ProgressStep,
  ProgressSteps,
  SingleProperty,
  StepCard,
  StepNav,
  StepperLayout,
  useBreadcrumbs,
} from 'waldur-ui';

import { appCrumb, PAGE_TITLES } from '../components';
import { ContributionsTable } from '../ContributionsTable';
import { proposalStateBadge } from '../format';
import { offeringTeamProposalUrl } from '../links';
import { Provider } from '../providers';
import { pageHref, useScrollToHash } from '../router';

/**
 * The workflow as the portal's proposal page draws it (WorkflowTimeline): a
 * step the call disabled is left out; one whose condition did not hold reads
 * "Not needed" and counts as passed; the step a rejected proposal stopped
 * at reads "Rejected", every step after it "Not reached". Steps of one stage
 * run at the same time and share a checkpoint. Submission comes first.
 */
const isConditionSkipped = (step: ProposalWorkflowStepInstance) =>
  step.status === 'skipped' && step.skipped_reason === 'condition_not_met';

const STATUS_LABELS: Record<string, () => string> = {
  completed: () => translate('Completed'),
  active: () => translate('In progress'),
  expired: () => translate('Overdue'),
  pending: () => translate('Pending'),
  withdrawn: () => translate('Withdrawn'),
};

const workflowCheckpoints = (
  all: ProposalWorkflowStepInstance[],
  proposalState: string,
): ProgressStep[] => {
  const steps = all.filter(
    (step) => step.status !== 'skipped' || isConditionSkipped(step),
  );
  let failure = steps.findIndex((step) => step.rejection_reason !== null);
  if (failure === -1 && proposalState === 'rejected') {
    failure = steps.findIndex(
      (step) => step.status !== 'completed' && !isConditionSkipped(step),
    );
  }
  const read = (step: ProposalWorkflowStepInstance, index: number) => ({
    step,
    failed: index === failure,
    line:
      failure !== -1 && index > failure
        ? translate('Not reached')
        : index === failure
          ? translate('Rejected')
          : isConditionSkipped(step)
            ? translate('Not needed')
            : (STATUS_LABELS[step.status]?.() ?? step.status),
    done:
      step.status === 'completed' ||
      index === failure ||
      isConditionSkipped(step),
  });
  const groups: ReturnType<typeof read>[][] = [];
  steps.forEach((step, index) => {
    const last = groups[groups.length - 1];
    const stage = step.stage ?? step.order;
    if (last && (last[0].step.stage ?? last[0].step.order) === stage) {
      last.push(read(step, index));
    } else {
      groups.push([read(step, index)]);
    }
  });
  return [
    { key: 'submission', label: translate('Submission'), completed: true },
    ...groups.map((group) => ({
      key: group[0].step.uuid,
      label: (
        <div className="flex flex-col gap-1">
          {group.map(({ step }) => (
            <span key={step.uuid}>{step.status_label || step.step_name}</span>
          ))}
        </div>
      ),
      description: group.map(({ step, line }) => (
        <span key={step.uuid} className="block px-1.5">
          {line}
        </span>
      )),
      completed: group.every(({ done }) => done),
      variant: group.some(({ failed }) => failed)
        ? ('danger' as const)
        : undefined,
    })),
  ];
};

/** A checkpoint keeps this width; past what the card holds, the row scrolls. */
const STEP_MIN_WIDTH = 120;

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
 * which are submitted, handed on and accepted here. The step's form and
 * the rest of the proposal are on the portal's page, linked.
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
    const map = new Map<string, StepContribution[]>();
    for (const contribution of contributions.data ?? []) {
      if (
        contribution.is_additional &&
        !['pending', 'accepted', 'submitted'].includes(contribution.status)
      ) {
        // An additional assessment taken back is out of the work.
        continue;
      }
      const list = map.get(contribution.proposal_step_uuid) ?? [];
      list.push(contribution);
      map.set(contribution.proposal_step_uuid, list);
    }
    return map;
  }, [contributions.data]);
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
  const checkpoints = workflowCheckpoints(steps, data.state);
  const state = proposalStateBadge(data.state);
  const stepsWithWork = steps.filter((step) => byStep.has(step.uuid));

  return (
    <Page>
      <PageHeader
        title={data.name}
        badge={
          <Badge variant={state.variant} shape="pill">
            {state.label}
          </Badge>
        }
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

      {/* The workflow as the portal's proposal page shows it. */}
      {/* As the portal's proposal page (WorkflowTimeline): the tracker in a
          bordered Panel, scrolling when its steps outgrow it. */}
      <Panel cardBordered className="overflow-hidden">
        <div className="overflow-x-auto py-1.5">
          <div
            className="min-w-[var(--steps-width)]"
            style={
              {
                '--steps-width': `${checkpoints.length * STEP_MIN_WIDTH}px`,
              } as CSSProperties
            }
          >
            <ProgressSteps steps={checkpoints} bgClass="bg-primary" />
          </div>
        </div>
      </Panel>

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
              <PropertyList.Item
                label={translate('Call')}
                value={data.call_name}
              />
              <PropertyList.Item
                label={translate('Round')}
                value={data.round?.name}
              />
              <PropertyList.Item
                label={translate('Applicant')}
                value={data.created_by_name}
              />
              <PropertyList.Item
                label={translate('Science fields')}
                value={
                  data.science_fields?.length
                    ? data.science_fields
                        .map(
                          (field) => `${field.sub_domain_name} ${field.share}%`,
                        )
                        .join('; ')
                    : null
                }
              />
              <PropertyList.Item
                label={translate('Submitted')}
                value={formatDateValue(data.submitted_at)}
              />
              <PropertyList.Item
                label={translate('Duration')}
                value={
                  data.requested_duration_months
                    ? translate('{count} months', {
                        count: data.requested_duration_months,
                      })
                    : null
                }
              />
            </PropertyList>
          </StepCard>

          {/* As the portal's proposal page (StepContributionsSection): one
              collapsible card per step, "{step}: contributions", with the
              step's contribution cards in it. */}
          {contributions.isLoading || states.isLoading ? (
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
                    query={contributions}
                    rows={stepContributions}
                    requestsByOffering={requestsByOffering}
                    proposal={data}
                    step={step}
                    viewer={me.data}
                    formHref={
                      provider
                        ? offeringTeamProposalUrl(
                            provider.uuid,
                            proposalUuid,
                            stepSection(step),
                          )
                        : undefined
                    }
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
              label={translate('Summary')}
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
