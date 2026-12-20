import {
  CheckIcon,
  ShieldCheckIcon,
  TrayIcon,
  WarningOctagonIcon,
  XIcon,
} from '@phosphor-icons/react';
import { ReactNode } from 'react';
import { formatDate, formatDaysUntil, translate } from 'waldur-i18n-runtime';
import {
  assignmentItemsAccept,
  assignmentItemsDecline,
  CallReviewerPool,
  callReviewerPoolsAccept,
  callReviewerPoolsDecline,
  ExpertContract,
  MyAssignmentBatchDetail,
  MyAssignmentItem,
  MyTask,
  ProposalRoleAssignment,
  proposalRoleAssignmentsConfirmNoConflict,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import {
  CallGroup,
  CoiDeclaration,
  ConflictCheckCard,
  describeConflictApplicant,
  formatAffiliations,
  groupByCall,
  ReportConflictDialog,
} from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import { Badge, BaseButton, NoResult, TextLink, useModal } from 'waldur-ui';

import { isWrittenHere, portalReviewsUrl, reportTaskUrl } from '../links';
import {
  EXPERT_WORKSPACE_QUERY_KEY,
  ExpertTasks,
  useExpertTasks,
} from '../queries';
import { taskContributionUuid } from '../report/reportSteps';
import { pageHref, proposalHref, reportHref } from '../router';

/** A call and its cut-off, over the rows they hold. */
const CallGroupList = <T,>({
  name,
  groups,
  renderItem,
}: {
  /** Which list: names each group's heading for tests. */
  name: string;
  groups: CallGroup<T>[];
  renderItem: (item: T) => ReactNode;
}) => (
  <div className="flex flex-col gap-4">
    {groups.map((group) => (
      <div key={group.key} className="flex flex-col">
        <h4
          className="mb-1 text-sm font-semibold text-tertiary"
          data-testid={`${name}-group`}
        >
          {group.roundName
            ? translate('{call} · {round}', {
                call: group.callName,
                round: group.roundName,
              })
            : group.callName}
        </h4>
        <ul className="m-0 flex list-none flex-col p-0">
          {group.items.map(renderItem)}
        </ul>
      </div>
    ))}
  </div>
);

/** One piece of work: what it is on the left, what to do on the right. */
const TaskRow = ({
  title,
  detail,
  actions,
}: {
  title: ReactNode;
  detail?: ReactNode;
  actions?: ReactNode;
}) => (
  <li className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3 last:border-b-0">
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="font-medium text-primary">{title}</div>
      {detail ? <div className="text-sm text-quaternary">{detail}</div> : null}
    </div>
    {actions ? (
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    ) : null}
  </li>
);

const Due = ({ at, overdue }: { at: string | null; overdue?: boolean }) =>
  at ? (
    <span className="flex items-center gap-1.5 text-sm">
      <span>{translate('Due {date}', { date: formatDate(at) })}</span>
      {overdue ? (
        <Badge variant="danger" size="sm" shape="pill">
          {translate('Overdue')}
        </Badge>
      ) : (
        <span className="text-quaternary">{formatDaysUntil(at)}</span>
      )}
    </span>
  ) : null;

/** An unsigned contract, or an evaluator role waiting for one. */
type ContractEntry =
  | { kind: 'contract'; contract: ExpertContract }
  | { kind: 'role'; role: ProposalRoleAssignment };

/**
 * Contracts not yet signed, and the evaluator roles that give nothing until
 * one is: a call that requires contracts opens its proposals only under a
 * signed one, whenever the role was granted. Both are listed under one
 * heading per call and cut-off. A role shows its proposal's title only, as
 * the API gives it; the proposal itself stays closed. A role that also asks
 * for the conflict-of-interest confirmation says that the confirmation, taken
 * once the contract is signed, is what opens it.
 */
const ContractsSection = ({
  contracts,
  roles,
}: {
  contracts: ExpertContract[];
  roles: ProposalRoleAssignment[];
}) => (
  <SectionCard
    title={translate('Waiting for your contract')}
    description={translate(
      'The proposals of these calls open to you once your contract is signed. The peer-review office records the signature.',
    )}
  >
    <CallGroupList<ContractEntry>
      name="contracts"
      groups={groupByCall<ContractEntry>(
        [
          ...contracts.map((contract) => ({
            kind: 'contract' as const,
            contract,
          })),
          ...roles.map((role) => ({ kind: 'role' as const, role })),
        ],
        (entry) =>
          entry.kind === 'contract'
            ? {
                callUuid: entry.contract.call,
                callName: entry.contract.call_name,
                roundUuid: entry.contract.round,
                roundName: entry.contract.round_name,
              }
            : {
                callUuid: entry.role.call_uuid,
                callName: entry.role.call_name,
              },
      )}
      renderItem={(entry) =>
        entry.kind === 'contract' ? (
          <TaskRow
            key={entry.contract.uuid}
            title={translate('Contract not signed yet')}
            detail={
              entry.contract.reference
                ? translate('Reference {reference}', {
                    reference: entry.contract.reference,
                  })
                : undefined
            }
            actions={
              <Badge variant="warning" shape="pill">
                {translate('Unsigned')}
              </Badge>
            }
          />
        ) : (
          <TaskRow
            key={entry.role.uuid}
            title={entry.role.proposal_name}
            detail={entry.role.role_name}
            actions={
              <Badge variant="warning" shape="pill">
                {entry.role.awaits_coi_confirmation
                  ? translate(
                      'Opens once your contract is signed and you confirm no conflict of interest',
                    )
                  : translate('Opens once your contract is signed')}
              </Badge>
            }
          />
        )
      }
    />
  </SectionCard>
);

const ConfirmNoConflictButton = ({
  role,
}: {
  role: ProposalRoleAssignment;
}) => {
  const { mutate, isPending } = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      proposalRoleAssignmentsConfirmNoConflict({ path: { uuid: role.uuid } }),
    confirmation: {
      title: translate('Confirm no conflict of interest'),
      body: (
        <>
          {role.conflict_check ? (
            <div className="mb-4">
              <ConflictCheckCard check={role.conflict_check} />
            </div>
          ) : null}
          <CoiDeclaration
            text={role.coi_declaration_text}
            fallback={translate(
              'I confirm that I have no conflict of interest with the proposal {proposal}: no personal, professional or financial tie to its applicants that could bias my evaluation.',
              { proposal: role.proposal_name },
            )}
          />
        </>
      ),
      options: {
        positiveButton: translate('Confirm'),
        positiveButtonVariant: 'primary',
      },
    },
    successMessage: translate('Thank you. The proposal is now open to you.'),
    errorMessage: translate('Unable to confirm.'),
  });
  return (
    <BaseButton
      label={translate('No conflict')}
      iconNode={<ShieldCheckIcon weight="bold" />}
      variant="primary"
      size="sm"
      pending={isPending}
      onClick={() => mutate()}
    />
  );
};

/**
 * Reporting a conflict closes the proposal to the expert until the call's
 * managers settle it, so the role leaves this list. The dialog closes only
 * once the app's queries are read again, so the row cannot be confirmed in
 * between.
 */
const ReportConflictButton = ({ role }: { role: ProposalRoleAssignment }) => {
  const { openDialog } = useModal();
  return (
    <BaseButton
      label={translate('Report a conflict')}
      iconNode={<WarningOctagonIcon weight="bold" />}
      variant="secondary"
      size="sm"
      onClick={() =>
        openDialog(ReportConflictDialog, {
          resolve: {
            assignment: role,
            invalidateQueries: [{ queryKey: [EXPERT_WORKSPACE_QUERY_KEY] }],
          },
          size: 'md',
        })
      }
    />
  );
};

/**
 * What the expert reads to decide on a conflict before the proposal opens:
 * their part, the team with its institutions and the resources asked for,
 * as far as the call shows them. Only what the API gives is shown; a team
 * the call hides entirely reads as one phrase, not once per member.
 */
const ConflictCheckDetail = ({ role }: { role: ProposalRoleAssignment }) => {
  const applicants = role.conflict_check?.applicants ?? [];
  const shown = applicants.filter(
    (applicant) =>
      applicant.full_name ||
      applicant.organization ||
      formatAffiliations(applicant.affiliations).length,
  );
  const team = shown.length
    ? applicants.map(describeConflictApplicant).join('; ')
    : applicants.length
      ? translate('not shown by the call')
      : '';
  const resources = role.conflict_check?.requested_offerings ?? [];
  return (
    <div className="flex flex-col gap-0.5">
      <span>{role.role_name}</span>
      {team ? (
        <span data-testid="conflict-team">
          {translate('Team: {applicants}', { applicants: team })}
        </span>
      ) : null}
      {resources.length ? (
        <span data-testid="conflict-resources">
          {translate('Requests: {resources}', {
            resources: resources.join(', '),
          })}
        </span>
      ) : null}
    </div>
  );
};

const ConflictsSection = ({
  conflicts,
}: {
  conflicts: ProposalRoleAssignment[];
}) => (
  <SectionCard
    title={translate('Confirm you have no conflict of interest')}
    description={translate(
      'You see the title, the team and their institutions, as far as the call shows them, and the resources requested. The proposal opens after you confirm.',
    )}
    actions={
      <Badge variant="warning" shape="pill">
        {translate('{count} to confirm', { count: conflicts.length })}
      </Badge>
    }
  >
    <CallGroupList
      name="conflicts"
      groups={groupByCall(conflicts, (role) => ({
        callUuid: role.call_uuid,
        callName: role.call_name,
      }))}
      renderItem={(role) => (
        <TaskRow
          key={role.uuid}
          title={role.proposal_name}
          detail={<ConflictCheckDetail role={role} />}
          actions={
            <>
              <ReportConflictButton role={role} />
              <ConfirmNoConflictButton role={role} />
            </>
          }
        />
      )}
    />
  </SectionCard>
);

/** Declining asks why, optionally: the call team reads it. */
const declineReasonOptions = () => ({
  positiveButton: translate('Decline'),
  positiveButtonVariant: 'danger' as const,
  showInput: true,
  inputLabel: translate('Reason'),
  inputPlaceholder: translate('Optional, for example a conflict of interest'),
  inputRequired: false,
});

const declineReason = (result: { input?: string } | void) =>
  (result && result.input?.trim()) || translate('User declined');

const PoolInvitationActions = ({
  invitation,
}: {
  invitation: CallReviewerPool;
}) => {
  const accept = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      callReviewerPoolsAccept({ path: { uuid: invitation.uuid }, body: [] }),
    confirmation: {
      title: translate('Accept invitation'),
      body: translate(
        'By accepting this invitation to review proposals for "{call}", you agree to:\n\n• Review assigned proposals within the specified deadlines\n• Maintain confidentiality of proposal contents\n• Declare any conflicts of interest',
        { call: invitation.call_name },
      ),
      options: {
        positiveButton: translate('Accept'),
        positiveButtonVariant: 'primary',
      },
    },
    successMessage: translate('Invitation accepted.'),
    errorMessage: translate('Unable to accept invitation.'),
  });
  const decline = useManagedMutation<
    unknown,
    unknown,
    { input?: string } | void
  >({
    mutationFn: (result) =>
      callReviewerPoolsDecline({
        path: { uuid: invitation.uuid },
        body: { reason: declineReason(result) },
      }),
    confirmation: {
      title: translate('Decline invitation'),
      body: translate(
        'Are you sure you want to decline the invitation to review proposals for "{call}"?',
        { call: invitation.call_name },
      ),
      options: declineReasonOptions(),
    },
    successMessage: translate('Invitation declined.'),
    errorMessage: translate('Unable to decline invitation.'),
  });
  return (
    <>
      <BaseButton
        label={translate('Decline')}
        iconNode={<XIcon weight="bold" />}
        variant="secondary"
        size="sm"
        pending={decline.isPending}
        onClick={() => decline.mutate()}
      />
      <BaseButton
        label={translate('Accept')}
        iconNode={<CheckIcon weight="bold" />}
        variant="primary"
        size="sm"
        pending={accept.isPending}
        onClick={() => accept.mutate()}
      />
    </>
  );
};

const AssignmentItemActions = ({ item }: { item: MyAssignmentItem }) => {
  const accept = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => assignmentItemsAccept({ path: { uuid: item.uuid } }),
    successMessage: translate('Assignment accepted.'),
    errorMessage: translate('Unable to accept.'),
  });
  const decline = useManagedMutation<
    unknown,
    unknown,
    { input?: string } | void
  >({
    mutationFn: (result) =>
      assignmentItemsDecline({
        path: { uuid: item.uuid },
        body: { reason: declineReason(result) },
      }),
    confirmation: {
      title: translate('Decline assignment'),
      body: translate(
        'Are you sure you want to decline reviewing this proposal: {proposal}?',
        { proposal: item.proposal_name },
      ),
      options: declineReasonOptions(),
    },
    successMessage: translate('Assignment declined.'),
    errorMessage: translate('Unable to decline.'),
  });
  return (
    <>
      <BaseButton
        label={translate('Decline')}
        iconNode={<XIcon weight="bold" />}
        variant="secondary"
        size="sm"
        pending={decline.isPending}
        onClick={() => decline.mutate()}
      />
      <BaseButton
        label={translate('Accept')}
        iconNode={<CheckIcon weight="bold" />}
        variant="primary"
        size="sm"
        pending={accept.isPending}
        onClick={() => accept.mutate()}
      />
    </>
  );
};

type Invitation =
  | { kind: 'pool'; invitation: CallReviewerPool }
  | {
      kind: 'assignment';
      batch: MyAssignmentBatchDetail;
      item: MyAssignmentItem;
    };

const invitationsOf = (
  invitations: CallReviewerPool[],
  batches: MyAssignmentBatchDetail[],
): Invitation[] => [
  ...invitations.map((invitation) => ({ kind: 'pool' as const, invitation })),
  ...batches.flatMap((batch) =>
    batch.items
      .filter((item) => item.status === 'pending' && !item.is_expired)
      .map((item) => ({ kind: 'assignment' as const, batch, item })),
  ),
];

const InvitationsSection = ({ items }: { items: Invitation[] }) => (
  <SectionCard
    title={translate('Invitations')}
    description={translate(
      'Calls that invite you to their reviewer pool, and proposals offered to you for review.',
    )}
  >
    <CallGroupList
      name="invitations"
      groups={groupByCall(items, (entry) =>
        entry.kind === 'pool'
          ? {
              callUuid: entry.invitation.call_uuid,
              callName: entry.invitation.call_name,
              roundUuid: entry.invitation.round_uuid,
              roundName: entry.invitation.round_name,
            }
          : {
              callUuid: entry.batch.call_uuid,
              callName: entry.batch.call_name,
            },
      )}
      renderItem={(entry) =>
        entry.kind === 'pool' ? (
          <TaskRow
            key={entry.invitation.uuid}
            title={translate('Join the reviewer pool')}
            detail={
              entry.invitation.invitation_expires_at
                ? translate('Answer by {date}', {
                    date: formatDate(entry.invitation.invitation_expires_at),
                  })
                : undefined
            }
            actions={<PoolInvitationActions invitation={entry.invitation} />}
          />
        ) : (
          <TaskRow
            key={entry.item.uuid}
            title={translate('Review {proposal}', {
              proposal: entry.item.proposal_name,
            })}
            detail={
              entry.item.expires_at
                ? translate('Answer by {date}', {
                    date: formatDate(entry.item.expires_at),
                  })
                : undefined
            }
            actions={<AssignmentItemActions item={entry.item} />}
          />
        )
      }
    />
  </SectionCard>
);

const ReportsSection = ({ reports }: { reports: MyTask[] }) => (
  <SectionCard
    title={translate('Reports to write')}
    description={translate(
      'Your reports and reviews, soonest due first. A report is written beside the proposal; a review is still written in the portal.',
    )}
  >
    <CallGroupList
      name="reports"
      groups={groupByCall(reports, (task) => ({
        callUuid: task.call_uuid,
        callName: task.call_name,
        roundUuid: task.round_uuid,
        roundName: task.round_name,
      }))}
      renderItem={(task) => {
        const here = isWrittenHere(task);
        const href = here ? null : reportTaskUrl(task);
        const proposal = task.proposal_uuid
          ? proposalHref(task.proposal_uuid)
          : null;
        return (
          <TaskRow
            key={task.key}
            title={
              task.proposal_name
                ? translate('{task}: {proposal}', {
                    task: task.needed_label,
                    proposal: task.proposal_name,
                  })
                : task.needed_label
            }
            detail={
              [task.step_name, task.detail].filter(Boolean).join(' · ') ||
              undefined
            }
            actions={
              <>
                <Due at={task.due_at} overdue={task.is_overdue} />
                {here ? (
                  <TextLink
                    to={reportHref(
                      task.proposal_uuid,
                      task.call_step_uuid,
                      taskContributionUuid(task),
                    )}
                  >
                    {task.needed === 'accept_delegation'
                      ? translate('Take over or hand back')
                      : translate('Write the report')}
                  </TextLink>
                ) : proposal ? (
                  <TextLink to={proposal}>
                    {translate('Read the proposal')}
                  </TextLink>
                ) : null}
                {href ? (
                  <TextLink to={href}>
                    {proposal
                      ? translate('Write in the portal')
                      : translate('Open')}
                  </TextLink>
                ) : null}
              </>
            }
          />
        );
      }}
    />
  </SectionCard>
);

const OtherWork = ({ count }: { count: number }) => (
  <p className="mb-0 text-sm text-quaternary">
    {translate(
      'Other tasks in the portal: {count}, such as work for an applicant or a call team.',
      { count },
    )}{' '}
    <TextLink to={portalReviewsUrl()}>{translate('Open your tasks')}</TextLink>
  </p>
);

const NothingToDo = () => (
  <NoResult
    icon={<TrayIcon weight="bold" size={24} />}
    title={translate('Nothing is waiting for you')}
    message={
      <>
        {translate(
          'Conflict confirmations, invitations and reports appear here as calls give them to you.',
        )}{' '}
        <TextLink to={pageHref('proposals')}>
          {translate('See the proposals open to you')}
        </TextLink>
      </>
    }
    noAction
  />
);

/** Whether the page has anything to show besides the other tasks' line. */
const hasExpertWork = (tasks: ExpertTasks) =>
  tasks.contracts.length > 0 ||
  tasks.awaitingContract.length > 0 ||
  tasks.conflicts.length > 0 ||
  tasks.invitations.length > 0 ||
  tasks.assignments.some((batch) =>
    batch.items.some((item) => item.status === 'pending' && !item.is_expired),
  ) ||
  tasks.reports.length > 0;

/**
 * Everything a call's expert has to do, by kind and, within each, by call and
 * cut-off: contracts waiting for a signature, conflicts of interest to
 * confirm, invitations and assignments to answer, reports to write. Answers
 * are given here, and reports written beside their proposal.
 */
export const TasksPage = () => {
  const tasks = useExpertTasks();
  const invitations = invitationsOf(tasks.invitations, tasks.assignments);
  return (
    <Page>
      <PageHeader
        title={translate('Your tasks')}
        description={translate(
          'What the calls you serve on are waiting for from you.',
        )}
      />
      <QueryState
        query={tasks}
        errorTitle={translate('Could not load your tasks')}
        isEmpty={!hasExpertWork(tasks)}
        empty={
          <div className="flex flex-col gap-4">
            <NothingToDo />
            {tasks.otherCount ? <OtherWork count={tasks.otherCount} /> : null}
          </div>
        }
      >
        {() => (
          <div className="flex flex-col gap-5">
            {tasks.contracts.length || tasks.awaitingContract.length ? (
              <ContractsSection
                contracts={tasks.contracts}
                roles={tasks.awaitingContract}
              />
            ) : null}
            {tasks.conflicts.length ? (
              <ConflictsSection conflicts={tasks.conflicts} />
            ) : null}
            {invitations.length ? (
              <InvitationsSection items={invitations} />
            ) : null}
            {tasks.reports.length ? (
              <ReportsSection reports={tasks.reports} />
            ) : null}
            {tasks.otherCount ? <OtherWork count={tasks.otherCount} /> : null}
          </div>
        )}
      </QueryState>
    </Page>
  );
};
