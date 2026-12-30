import { UsersThreeIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  PanelAssignmentSummary,
  PanelAssignmentSummaryExpert,
  PanelAssignmentSummaryGap,
  PanelAssignmentSummaryHolding,
  Proposal,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import {
  ChairedPanel,
  contractLabel,
  pickingRefusal,
  pickingStepKeys,
  pickProgress,
  workloadLabel,
} from 'waldur-proposals';
import {
  Badge,
  BaseButton,
  Card,
  CardContent,
  NoResult,
  TextLink,
} from 'waldur-ui';

import { ProposalTasks, reportTasksByProposal } from '../panel/ProposalTasks';
import {
  useCallWorkflowSteps,
  useChairedPanels,
  usePanelMemberRoles,
  usePanelProposals,
  usePanelSummary,
} from '../panel/queries';
import { RapporteurPicker } from '../panel/RapporteurPicker';
import { useMyTasks } from '../queries';
import { pageHref, panelHref, proposalHref } from '../router';

const panelTitle = (panel: ChairedPanel) =>
  translate('{call} · {round}', {
    call: panel.callName,
    round: panel.roundName,
  });

/** The panels the user chairs, one per coming cut-off. */
export const PanelsPage = () => {
  const chaired = useChairedPanels();
  return (
    <Page>
      <PageHeader
        title={translate('Panels')}
        description={translate(
          'The domain panels you chair: pick a lead and a second rapporteur for each of their proposals.',
        )}
      />
      <QueryState
        query={{
          isLoading: chaired.isLoading,
          isError: chaired.isLoadingError,
          refetch: chaired.refetch,
        }}
        errorTitle={translate('Could not load your panels')}
        isEmpty={!chaired.panels.length}
        empty={
          <Card>
            <CardContent>
              <NoResult
                icon={<UsersThreeIcon weight="bold" size={24} />}
                title={translate('You chair no panel')}
                message={translate(
                  'A panel appears here for each coming cut-off of a call where you chair a domain panel.',
                )}
                noAction
              />
            </CardContent>
          </Card>
        }
      >
        {() => (
          <SectionCard title={translate('Your panels')}>
            <ul className="m-0 flex list-none flex-col p-0">
              {chaired.panels.map((panel) => (
                <li
                  key={panel.key}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3 last:border-b-0"
                  data-testid="chaired-panel"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <TextLink to={panelHref(panel.roundUuid, panel.panelUuid)}>
                      {panel.panelName}
                    </TextLink>
                    <span className="text-sm text-quaternary">
                      {panelTitle(panel)}
                      {panel.roundCutoffTime
                        ? ` · ${translate('Cut-off {date}', { date: formatDate(panel.roundCutoffTime) })}`
                        : ''}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
      </QueryState>
    </Page>
  );
};

type PanelHolding = PanelAssignmentSummaryHolding &
  Pick<PanelAssignmentSummaryExpert, 'full_name' | 'contract_state'>;

/** Each proposal's holdings and gaps, from the panel's summary. */
const byProposal = (summary: PanelAssignmentSummary | undefined) => {
  const holdings = new Map<string, PanelHolding[]>();
  const gaps = new Map<string, PanelAssignmentSummaryGap[]>();
  for (const expert of summary?.experts ?? []) {
    for (const holding of expert.holdings) {
      holdings.set(holding.proposal_uuid, [
        ...(holdings.get(holding.proposal_uuid) ?? []),
        {
          ...holding,
          full_name: expert.full_name,
          contract_state: expert.contract_state,
        },
      ]);
    }
  }
  for (const gap of summary?.gaps ?? []) {
    gaps.set(gap.proposal_uuid, [...(gaps.get(gap.proposal_uuid) ?? []), gap]);
  }
  return { holdings, gaps };
};

const GapBadges = ({ gaps }: { gaps: PanelAssignmentSummaryGap[] }) => (
  <>
    {gaps.map((gap) => (
      <span key={gap.role_uuid} className="flex flex-wrap gap-1.5">
        {gap.missing_holders > 0 ? (
          <Badge variant="warning" size="sm" shape="pill">
            {translate('{role}: {count} to pick', {
              count: gap.missing_holders,
              role: gap.role_name,
            })}
          </Badge>
        ) : null}
        {gap.missing_lead ? (
          <Badge variant="warning" size="sm" shape="pill">
            {translate('No lead')}
          </Badge>
        ) : null}
      </span>
    ))}
  </>
);

const ProgressBadge = ({ holding }: { holding: PanelHolding }) => {
  const progress = pickProgress(holding, holding.contract_state);
  return (
    <Badge variant={progress.variant} size="sm" shape="pill" tone="outline">
      {progress.label}
    </Badge>
  );
};

const ProposalRow = ({
  proposal,
  callUuid,
  holdings,
  gaps,
  tasks,
  stepKeys,
}: {
  proposal: Proposal;
  callUuid: string;
  holdings: PanelHolding[];
  gaps: PanelAssignmentSummaryGap[];
  /** The user's own reports on the proposal, such as the final feedback. */
  tasks: MyTask[];
  /** The steps that pick the rapporteurs; undefined while not known. */
  stepKeys: Set<string> | undefined;
}) => {
  const [open, setOpen] = useState(false);
  const refusal = pickingRefusal(proposal, stepKeys);
  const lead = holdings.filter((holding) => holding.is_lead);
  const others = holdings.filter((holding) => !holding.is_lead);
  return (
    <li
      className="flex flex-col gap-3 border-b border-divider py-3 last:border-b-0"
      data-testid="panel-proposal"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <TextLink to={proposalHref(proposal.uuid)}>{proposal.name}</TextLink>
          <span className="text-sm text-quaternary">{proposal.slug}</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {[
              { label: translate('Lead'), rows: lead },
              { label: translate('Second'), rows: others },
            ].map(({ label, rows }) => (
              <span key={label} className="flex flex-wrap items-center gap-1.5">
                <span className="text-tertiary">{label}:</span>
                {rows.length ? (
                  rows.map((holding) => (
                    <span
                      key={`${holding.role_uuid}-${holding.full_name}`}
                      className="flex items-center gap-1.5"
                    >
                      <span className="text-primary">{holding.full_name}</span>
                      <ProgressBadge holding={holding} />
                    </span>
                  ))
                ) : (
                  <span className="text-quaternary">—</span>
                )}
              </span>
            ))}
            <GapBadges gaps={gaps} />
          </div>
          <ProposalTasks tasks={tasks} />
        </div>
        <BaseButton
          label={open ? translate('Close') : translate('Pick rapporteurs')}
          variant="tertiary"
          size="sm"
          disabled={Boolean(refusal)}
          disabledReason={refusal}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        />
      </div>
      {open && !refusal ? (
        <div className="rounded-lg border border-secondary p-4">
          <RapporteurPicker proposalUuid={proposal.uuid} callUuid={callUuid} />
        </div>
      ) : null}
    </li>
  );
};

const ContractBadge = ({
  expert,
}: {
  expert: Pick<PanelAssignmentSummaryExpert, 'contract_state'>;
}) => {
  const contract = contractLabel(expert.contract_state);
  return contract ? (
    <Badge variant={contract.variant} size="sm" shape="pill" tone="outline">
      {contract.label}
    </Badge>
  ) : null;
};

/** The panel's experts and their load in the cut-off, from the summary. */
const ExpertsCard = ({ summary }: { summary: PanelAssignmentSummary }) => (
  <SectionCard
    title={translate('Experts')}
    description={
      summary.workload_limit != null
        ? translate('The call warns above {limit} proposals per expert.', {
            limit: summary.workload_limit,
          })
        : undefined
    }
  >
    <ul className="m-0 flex list-none flex-col p-0">
      {summary.experts.map((expert) => (
        <li
          key={expert.user_uuid}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-2 last:border-b-0"
          data-testid="panel-expert"
        >
          <span className="flex flex-wrap items-center gap-2 text-primary">
            {expert.full_name}
            {expert.is_chair ? (
              <Badge variant="neutral" size="sm" shape="pill">
                {translate('Chair')}
              </Badge>
            ) : null}
            {expert.availability === 'unavailable' ? (
              <Badge variant="danger" size="sm" shape="pill" tone="outline">
                {translate('Not available')}
              </Badge>
            ) : expert.availability === 'available' ? (
              <Badge variant="success" size="sm" shape="pill" tone="outline">
                {translate('Available')}
              </Badge>
            ) : null}
            <ContractBadge expert={expert} />
            {expert.workload_warning ? (
              <Badge variant="warning" size="sm" shape="pill">
                {translate('At the workload limit')}
              </Badge>
            ) : null}
          </span>
          <span className="text-sm text-quaternary">
            {workloadLabel(expert)}
          </span>
        </li>
      ))}
    </ul>
  </SectionCard>
);

const PanelContent = ({ panel }: { panel: ChairedPanel }) => {
  const proposals = usePanelProposals(panel.roundUuid, panel.panelUuid);
  const summary = usePanelSummary(
    panel.callUuid,
    panel.roundUuid,
    panel.panelUuid,
  );
  const { holdings, gaps } = useMemo(
    () => byProposal(summary.data),
    [summary.data],
  );
  // The chair's own reports, such as the final feedback: a failed read
  // leaves the rows without them.
  const myTasks = useMyTasks();
  const tasks = useMemo(
    () => reportTasksByProposal(myTasks.data ?? []),
    [myTasks.data],
  );
  // Which step picks the rapporteurs: read from the call's steps and roles.
  // Should either fail to load, the backend says when a proposal is not at it.
  const roles = usePanelMemberRoles(panel.callUuid);
  const steps = useCallWorkflowSteps(panel.callUuid);
  const stepKeys = useMemo(
    () =>
      roles.data && steps.data
        ? pickingStepKeys(
            steps.data,
            roles.data.map((role) => role.uuid),
          )
        : undefined,
    [roles.data, steps.data],
  );
  return (
    <QueryState
      query={{
        isLoading: proposals.isLoading || summary.isLoading,
        isError: proposals.isLoadingError || summary.isLoadingError,
        refetch: () => Promise.all([proposals.refetch(), summary.refetch()]),
      }}
      errorTitle={translate("Could not load the panel's proposals")}
      errorMessage={translate(
        'On a call that requires an expert contract, the panel opens once yours covering this cut-off is signed.',
      )}
      isEmpty={!proposals.data?.length}
      empty={
        <NoResult
          icon={<UsersThreeIcon weight="bold" size={24} />}
          title={translate('No proposal is routed to this panel')}
          message={translate(
            'The proposals of this cut-off appear here once they are routed to your panel.',
          )}
          noAction
        />
      }
    >
      {() => (
        <div className="flex flex-col gap-5">
          <SectionCard title={translate('Proposals')}>
            <ul className="m-0 flex list-none flex-col p-0">
              {(proposals.data ?? []).map((proposal) => (
                <ProposalRow
                  key={proposal.uuid}
                  proposal={proposal}
                  callUuid={panel.callUuid}
                  holdings={holdings.get(proposal.uuid) ?? []}
                  gaps={gaps.get(proposal.uuid) ?? []}
                  tasks={tasks.get(proposal.uuid)}
                  stepKeys={stepKeys}
                />
              ))}
            </ul>
          </SectionCard>
          {summary.data?.experts.length ? (
            <ExpertsCard summary={summary.data} />
          ) : null}
        </div>
      )}
    </QueryState>
  );
};

/**
 * One panel the user chairs, in one cut-off: its proposals with their lead
 * and second rapporteur and where each pick stands, a picker per proposal,
 * and the panel's experts with their load. Only a panel the user chairs
 * opens; any other address reads as not theirs, without asking the API.
 */
export const PanelPage = ({
  roundUuid,
  panelUuid,
}: {
  roundUuid: string;
  panelUuid: string;
}) => {
  const chaired = useChairedPanels();
  const panel = chaired.panels.find(
    (item) => item.roundUuid === roundUuid && item.panelUuid === panelUuid,
  );
  return (
    <Page>
      <PageHeader
        title={panel?.panelName ?? translate('Panel')}
        description={panel ? panelTitle(panel) : undefined}
        context={
          <TextLink to={pageHref('panels')}>{translate('Panels')}</TextLink>
        }
      />
      <QueryState
        query={{
          isLoading: chaired.isLoading,
          isError: chaired.isLoadingError,
          refetch: chaired.refetch,
        }}
        errorTitle={translate('Could not load your panels')}
        isEmpty={!panel}
        empty={
          <NoResult
            icon={<UsersThreeIcon weight="bold" size={24} />}
            title={translate('You do not chair this panel')}
            message={translate(
              'Only the panels you chair in a coming cut-off open here.',
            )}
            noAction
          />
        }
      >
        {() => (panel ? <PanelContent panel={panel} /> : null)}
      </QueryState>
    </Page>
  );
};
