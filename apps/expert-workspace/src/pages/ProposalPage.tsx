import {
  FileTextIcon,
  LockSimpleIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { ReactNode, useState } from 'react';
import { formatUsageValue, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  Proposal,
  ProposalRoleAssignment,
  RequestedResource,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  getRequestedLines,
  isReportTask,
  isRoleInEffect,
} from 'waldur-proposals';
import { Card, CardContent, NoResult, Tabs, TextLink } from 'waldur-ui';

import { ApplicationTab } from '../proposal/ApplicationTab';
import { AssessmentTab } from '../proposal/AssessmentTab';
import { DocumentsTab } from '../proposal/DocumentsTab';
import { useProposal, useRequestedResources } from '../proposal/queries';
import {
  describeDueTasks,
  describeRoles,
  SummaryTab,
} from '../proposal/SummaryTab';
import { useMyRolesOnProposal, useMyTasks } from '../queries';
import { ReportPanel, useMyReports } from '../report/ReportPanel';
import { pageHref } from '../router';

/** "CPU partition: 400,000 node hours requested", every offering asked. */
const describeRequested = (rows: RequestedResource[]) => {
  const parts = rows
    .map((row) => {
      const amounts = getRequestedLines(
        row.limits,
        row.requested_offering?.components,
      )
        .map((line) =>
          [formatUsageValue(line.amount), line.unit].filter(Boolean).join(' '),
        )
        .join(', ');
      const name = row.requested_offering?.offering_name;
      return amounts && name ? `${name}: ${amounts}` : amounts || null;
    })
    .filter(Boolean);
  return parts.length
    ? translate('{resources} requested', { resources: parts.join('; ') })
    : null;
};

/** The muted line under the title: the user's part, when it is due, the ask. */
const HeaderLine = ({
  roles,
  tasks,
  requested,
}: {
  roles: ProposalRoleAssignment[];
  tasks: MyTask[];
  requested: RequestedResource[];
}) => {
  const parts = [
    roles.length
      ? translate('Your role: {role}', { role: describeRoles(roles) })
      : null,
    describeDueTasks(tasks)[0],
    describeRequested(requested),
  ].filter(Boolean);
  return parts.length ? <>{parts.join(' · ')}</> : null;
};

const BackToTasks = () => (
  <TextLink to={pageHref('tasks')}>{translate('Back to your tasks')}</TextLink>
);

/** The role waits for the expert to confirm no conflict: nothing to read yet. */
const AwaitingConfirmation = () => (
  <NoResult
    icon={<ShieldCheckIcon weight="bold" size={24} />}
    title={translate('Confirm you have no conflict of interest first')}
    message={
      <>
        {translate(
          'The proposal opens to you once you confirm, on your Tasks page.',
        )}{' '}
        <BackToTasks />
      </>
    }
    noAction
  />
);

/**
 * A role the call gives nothing until the expert's contract is signed. One
 * that also asks for the conflict-of-interest confirmation opens only once
 * that is given too, and the confirmation is taken after the signature.
 */
const AwaitingContract = ({ thenConfirm }: { thenConfirm: boolean }) => (
  <NoResult
    icon={<FileTextIcon weight="bold" size={24} />}
    title={translate('Waiting for your contract')}
    message={
      <>
        {thenConfirm
          ? translate(
              'Once your expert contract is signed, confirm you have no conflict of interest to open the proposal. The peer-review office records the signature.',
            )
          : translate(
              'The proposal opens to you once your expert contract is signed. The peer-review office records the signature.',
            )}{' '}
        <BackToTasks />
      </>
    }
    noAction
  />
);

/** No role in effect, or the API does not show the proposal to the user. */
const NotOpen = () => (
  <NoResult
    icon={<LockSimpleIcon weight="bold" size={24} />}
    title={translate('This proposal is not open to you')}
    message={
      <>
        {translate(
          'A proposal opens to you while you hold a role on it, with no conflict of interest standing.',
        )}{' '}
        <TextLink to={pageHref('proposals')}>
          {translate('See the proposals open to you')}
        </TextLink>
      </>
    }
    noAction
  />
);

const ProposalTabs = ({
  proposal,
  roles,
  tasks,
  requested,
}: {
  proposal: Proposal;
  roles: ProposalRoleAssignment[];
  tasks: MyTask[];
  requested: RequestedResource[];
}) => (
  <Card>
    <CardContent>
      <Tabs
        defaultValue="summary"
        listProps={{ className: 'mb-4' }}
        items={[
          {
            value: 'summary',
            title: translate('Summary'),
            content: (
              <SummaryTab
                proposal={proposal}
                roles={roles}
                tasks={tasks}
                requested={requested}
              />
            ),
          },
          {
            value: 'application',
            title: translate('Application form'),
            content: <ApplicationTab proposal={proposal} />,
          },
          {
            value: 'documents',
            title: translate('Documents'),
            content: <DocumentsTab proposal={proposal} />,
          },
          {
            value: 'assessment',
            title: translate('Technical assessment'),
            content: <AssessmentTab proposal={proposal} />,
          },
        ]}
      />
    </CardContent>
  </Card>
);

// What the API names a proposal by: a UUID, hex or with dashes. Anything
// else in the address is no proposal, and is not asked about.
const PROPOSAL_UUID =
  /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

/**
 * The proposal's tabs, with the user's reports beside them where there are
 * any. The tabs keep their place, and the tab open, as the reports come.
 */
const ProposalWithReports = ({
  tabs,
  reports,
}: {
  tabs: ReactNode;
  reports: ReactNode;
}) => (
  <div
    className={
      reports
        ? 'grid grid-cols-1 items-start gap-4 xl:grid-cols-2'
        : 'grid grid-cols-1 items-start gap-4'
    }
  >
    {tabs}
    {reports}
  </div>
);

/**
 * One proposal as an expert reads it: its summary, the application, its
 * documents and what earlier steps produced. It opens only on a role in
 * effect: while the role waits for a signed expert contract (on a call that
 * requires one) or for the conflict-of-interest confirmation, the page shows
 * nothing of the proposal and does not ask for it; the contract comes first,
 * as the confirmation is refused until it is signed. Whatever the API does
 * not show the user (a 403 or 404) reads as not open to them, not as an
 * error. The page shows the proposal's content, never its applicant team:
 * what the API returns about them follows the call's disclosure setting.
 * Beside it, the reports the user writes on it (see ReportPanel).
 */
export const ProposalPage = ({ proposalUuid }: { proposalUuid: string }) => {
  const valid = PROPOSAL_UUID.test(proposalUuid ?? '');
  const roles = useMyRolesOnProposal(proposalUuid, valid);
  const tasks = useMyTasks();
  const held = roles.data ?? [];
  const inEffect = held.filter(isRoleInEffect);
  // Only a role in effect opens the proposal; one waiting for its contract or
  // for confirmation, or with a conflict standing, does not. Without any
  // evaluator role the proposal may still be the user's to read (a pool
  // reviewer's review): the API decides.
  const waitingForContract = held.filter(
    (role) => role.awaits_expert_contract && !role.has_standing_conflict,
  );
  const awaitingContract = !inEffect.length && waitingForContract.length > 0;
  // The signature alone opens the proposal unless every such role also waits
  // for the confirmation.
  const thenConfirm = waitingForContract.every(
    (role) => role.awaits_coi_confirmation,
  );
  const awaiting =
    !inEffect.length &&
    !awaitingContract &&
    held.some(
      (role) => role.awaits_coi_confirmation && !role.has_standing_conflict,
    );
  const conflicted =
    !inEffect.length && held.some((role) => role.has_standing_conflict);
  const opens =
    valid && roles.isSuccess && !awaitingContract && !awaiting && !conflicted;
  const proposal = useProposal(proposalUuid, opens);
  const requested = useRequestedResources(proposalUuid, Boolean(proposal.data));
  const myTasks = (tasks.data ?? []).filter(
    (task) => task.proposal_uuid === proposalUuid && isReportTask(task),
  );
  const reports = useMyReports(
    proposalUuid,
    inEffect,
    myTasks,
    Boolean(proposal.data),
  );
  // Once shown, the panel stays: a form in it may hold answers not saved
  // yet while the reports are read again.
  const [shownFor, setShownFor] = useState<string | null>(null);
  if (reports.entries.length && shownFor !== proposalUuid) {
    setShownFor(proposalUuid);
  }
  const hasReports = shownFor === proposalUuid;
  // The page waits for the reports only the first time: read again (after
  // a failure, say), they load in their own column, and the tab open stays.
  const [readFor, setReadFor] = useState<string | null>(null);
  if (proposal.data && !reports.isLoading && readFor !== proposalUuid) {
    setReadFor(proposalUuid);
  }
  const firstReportsLoad = reports.isLoading && readFor !== proposalUuid;

  const name =
    proposal.data?.slug ||
    held[0]?.proposal_slug ||
    proposal.data?.name ||
    held[0]?.proposal_name;
  const breadcrumbs = [
    { key: 'tasks', text: translate('Tasks'), to: pageHref('tasks') },
    ...(name ? [{ key: 'proposal', text: name, active: true }] : []),
  ];
  const closed =
    !valid ||
    awaitingContract ||
    awaiting ||
    conflicted ||
    proposal.data === null;

  return (
    <Page>
      <PageHeader
        breadcrumbs={breadcrumbs}
        title={
          proposal.data?.name || held[0]?.proposal_name || translate('Proposal')
        }
        description={
          // A gate that closes on a refetch (a conflict recorded meanwhile)
          // takes the proposal's figures off the header too.
          !closed && proposal.data ? (
            <HeaderLine
              roles={inEffect}
              tasks={myTasks}
              requested={requested.data ?? []}
            />
          ) : null
        }
      />
      <QueryState
        query={{
          // A failed refetch keeps the page it had loaded.
          isLoading:
            valid &&
            (roles.isLoading ||
              (!closed && (proposal.isLoading || firstReportsLoad))),
          isError:
            valid &&
            (roles.isLoadingError || (!closed && proposal.isLoadingError)),
          // The proposal is asked for again only where it opens.
          refetch: () =>
            Promise.all([roles.refetch(), opens ? proposal.refetch() : null]),
        }}
        errorTitle={translate('Could not load the proposal')}
      >
        {() =>
          awaitingContract ? (
            <AwaitingContract thenConfirm={thenConfirm} />
          ) : awaiting ? (
            <AwaitingConfirmation />
          ) : closed || !proposal.data ? (
            <NotOpen />
          ) : (
            <ProposalWithReports
              tabs={
                <ProposalTabs
                  proposal={proposal.data}
                  roles={inEffect}
                  tasks={myTasks}
                  requested={requested.data ?? []}
                />
              }
              reports={
                reports.isError ? (
                  // The reports could not be read: said where they would be.
                  <QueryState
                    query={{
                      isLoading: false,
                      isError: true,
                      refetch: reports.refetch,
                    }}
                    errorTitle={translate('Could not load your reports')}
                  >
                    {null}
                  </QueryState>
                ) : reports.entries.length || hasReports ? (
                  <ReportPanel
                    proposal={proposal.data}
                    entries={reports.entries}
                    tasks={myTasks}
                  />
                ) : reports.isLoading ? (
                  <div data-testid="report-panel-loading">
                    <QueryState
                      query={{
                        isLoading: true,
                        isError: false,
                        refetch: reports.refetch,
                      }}
                      errorTitle={translate('Could not load your reports')}
                    >
                      {null}
                    </QueryState>
                  </div>
                ) : null
              }
            />
          )
        }
      </QueryState>
    </Page>
  );
};
