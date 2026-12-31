import {
  CheckIcon,
  FileTextIcon,
  ShieldCheckIcon,
  TrayIcon,
  WarningOctagonIcon,
  XIcon,
} from '@phosphor-icons/react';
import { ReactNode, useMemo } from 'react';
import {
  formatDate,
  formatDateTime,
  formatDaysUntil,
  translate,
} from 'waldur-i18n-runtime';
import {
  assignmentItemsAccept,
  assignmentItemsDecline,
  CallReviewerPool,
  callReviewerPoolsAccept,
  callReviewerPoolsDecline,
  ExpertAvailability,
  ExpertContract,
  MyAssignmentBatchDetail,
  MyAssignmentItem,
  MyTask,
  ProposalRoleAssignment,
  proposalRoleAssignmentsConfirmNoConflict,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import {
  AcceptAssignmentDialog,
  CallGroup,
  CoiDeclaration,
  ConflictCheckCard,
  describeConflictApplicant,
  formatAffiliations,
  groupByCall,
  ReportConflictDialog,
} from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import { Column, SimpleTable } from 'waldur-table';
import {
  AppLink,
  Badge,
  BaseButton,
  buttonVariants,
  Card,
  CardContent,
  NoResult,
  TextLink,
  useModal,
} from 'waldur-ui';

import { isWrittenHere, portalReviewsUrl, reportTaskUrl } from '../links';
import { AvailabilityStatus, firstUnanswered } from '../profile/availability';
import { AVAILABILITY_SECTION_ID } from '../profile/AvailabilitySection';
import { useAnswerAvailability, useMyAvailability } from '../profile/queries';
import {
  EXPERT_WORKSPACE_QUERY_KEY,
  ExpertTasks,
  useExpertTasks,
} from '../queries';
import { taskContributionUuid } from '../report/reportSteps';
import { describeRole } from '../roleLabel';
import { pageHref, proposalHref, reportHref } from '../router';

/** A call and its cut-off, as a group's heading. */
const CallGroupHeading = ({
  name,
  group,
}: {
  /** Which list: names the heading for tests. */
  name: string;
  group: CallGroup<unknown>;
}) => (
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
);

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
        <CallGroupHeading name={name} group={group} />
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

/** When a report is due: the date, and how far off it is or that it is
 * past. Nothing for a report without a deadline, or not started yet. */
const DueCell = ({ row: task }: { row: MyTask }) =>
  task.due_at ? (
    <span className="flex flex-col items-start gap-0.5">
      <span className="whitespace-nowrap text-primary">
        {formatDate(task.due_at)}
      </span>
      {task.is_overdue ? (
        <Badge variant="danger" size="sm" shape="pill">
          {translate('Overdue')}
        </Badge>
      ) : (
        <span className="text-xs">{formatDaysUntil(task.due_at)}</span>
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
              <ConflictCheckCard
                check={role.conflict_check}
                callUuid={role.call_uuid}
              />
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
const declineReasonOptions = (
  inputPlaceholder = translate('Optional, for example a conflict of interest'),
) => ({
  positiveButton: translate('Decline'),
  positiveButtonVariant: 'danger' as const,
  showInput: true,
  inputLabel: translate('Reason'),
  inputPlaceholder,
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

/**
 * Accept takes the assignment at once, unless the call asks reviewers to
 * declare having no conflict of interest: then a dialog takes the
 * declaration, or a conflict instead, so Decline no longer suggests giving
 * one as the reason.
 */
const AssignmentItemActions = ({
  item,
  callUuid,
}: {
  item: MyAssignmentItem;
  callUuid: string;
}) => {
  const { openDialog } = useModal();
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
      options: item.coi_confirmation_required
        ? declineReasonOptions(translate('Optional'))
        : declineReasonOptions(),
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
        onClick={() =>
          item.coi_confirmation_required
            ? openDialog(AcceptAssignmentDialog, {
                resolve: {
                  item,
                  callUuid,
                  invalidateQueries: [
                    { queryKey: [EXPERT_WORKSPACE_QUERY_KEY] },
                  ],
                },
                size: 'lg',
              })
            : accept.mutate()
        }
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
            actions={
              <AssignmentItemActions
                item={entry.item}
                callUuid={entry.batch.call_uuid}
              />
            }
          />
        )
      }
    />
  </SectionCard>
);

/** The proposal a report is on; a report on none, such as a round's, by
 * what it asks. */
const ProposalCell = ({ row: task }: { row: MyTask }) => (
  <span className="flex min-w-48 flex-col gap-0.5">
    <span className="font-medium text-primary">
      {task.proposal_name || task.needed_label}
    </span>
    {task.proposal_name && task.proposal_slug ? (
      <span className="text-xs text-quaternary">{task.proposal_slug}</span>
    ) : null}
  </span>
);

/**
 * The user's part: the step, and under it what the task asks when it is
 * more than writing the step's report (a review, completing the step, a
 * report handed over), the evaluator role it comes from, and what it is
 * about within the step, such as the offering a slot assesses.
 */
const PartCell = ({ row: task }: { row: MyTask }) => {
  const role = task.role_name
    ? describeRole({ role_name: task.role_name, is_lead: task.is_lead })
    : null;
  const notes = [
    task.step_name && task.needed !== 'contribute' ? task.needed_label : null,
    role,
    task.detail && task.detail !== task.role_name ? task.detail : null,
  ].filter(Boolean);
  return (
    <span className="flex min-w-40 flex-col gap-0.5">
      <span className="text-primary">
        {task.step_name || task.needed_label}
      </span>
      {notes.length ? (
        <span className="text-xs" data-testid="report-part-notes">
          {notes.join(' · ')}
        </span>
      ) : null}
    </span>
  );
};

/**
 * Where the report stands: a step not started yet waits for the steps it
 * reads; a report with a form is not started or has a draft saved, with
 * how many of its required questions are answered. Nothing for the rest.
 */
const StatusCell = ({ row: task }: { row: MyTask }) => {
  if (task.is_upcoming) {
    const waitsFor = task.waits_for ?? [];
    return (
      <Badge variant="neutral" shape="pill">
        {waitsFor.length
          ? translate('Opens when {steps} are in', {
              steps: waitsFor.join(', '),
            })
          : translate('Not started yet')}
      </Badge>
    );
  }
  if (task.progress?.status === 'draft') {
    return (
      <span className="flex flex-col items-start gap-0.5">
        <Badge variant="info" shape="pill">
          {translate('Draft saved')}
        </Badge>
        {task.progress.required > 0 ? (
          <span className="whitespace-nowrap text-xs">
            {translate('{answered} of {required} answered', {
              answered: task.progress.answered,
              required: task.progress.required,
            })}
          </span>
        ) : null}
      </span>
    );
  }
  if (task.progress?.status === 'not_started') {
    return (
      <Badge variant="neutral" shape="pill">
        {translate('Not started')}
      </Badge>
    );
  }
  return null;
};

/** What the link to a report written here says: where its form stands. */
const writeLabel = (task: MyTask) => {
  if (task.needed === 'accept_delegation') {
    return translate('Take over or hand back');
  }
  if (task.needed === 'approve') return translate('Approve or return');
  if (task.progress?.status === 'draft') return translate('Continue');
  if (task.progress?.status === 'not_started') return translate('Start');
  return translate('Write the report');
};

/**
 * A link's name for a screen reader: every row has the same links, so each
 * says which proposal it is for. A task on no proposal keeps its text.
 */
const linkLabel = (task: MyTask, action: string) =>
  task.proposal_name
    ? translate('{action}: {proposal}', {
        action,
        proposal: task.proposal_name,
      })
    : undefined;

const ReadProposalLink = ({ task, to }: { task: MyTask; to: string }) => {
  const action = translate('Read the proposal');
  return (
    <TextLink
      to={to}
      className="whitespace-nowrap"
      aria-label={linkLabel(task, action)}
    >
      {action}
    </TextLink>
  );
};

/**
 * Where the report is written: beside the proposal here, or in the portal
 * with the proposal readable here. A step not started yet gives nothing to
 * write; its proposal is still there to read, and the proposal page tells
 * the user when it is not open to them yet.
 */
const OpenCell = ({ row: task }: { row: MyTask }) => {
  const proposal = task.proposal_uuid ? proposalHref(task.proposal_uuid) : null;
  if (task.is_upcoming) {
    return proposal ? <ReadProposalLink task={task} to={proposal} /> : null;
  }
  const here = isWrittenHere(task);
  const href = here ? null : reportTaskUrl(task);
  const write = writeLabel(task);
  const portalAction = proposal
    ? translate('Write in the portal')
    : translate('Open');
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {here ? (
        <AppLink
          to={reportHref(
            task.proposal_uuid,
            task.call_step_uuid,
            taskContributionUuid(task),
          )}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          aria-label={linkLabel(task, write)}
        >
          {write}
        </AppLink>
      ) : proposal ? (
        <ReadProposalLink task={task} to={proposal} />
      ) : null}
      {href ? (
        <TextLink
          to={href}
          className="whitespace-nowrap"
          aria-label={linkLabel(task, portalAction)}
        >
          {portalAction}
        </TextLink>
      ) : null}
    </span>
  );
};

const reportColumns = (): Column<MyTask>[] => [
  { title: translate('Proposal'), render: ProposalCell },
  { title: translate('Your part'), render: PartCell },
  { title: translate('Due'), render: DueCell },
  { title: translate('Status'), render: StatusCell },
  { title: translate('Open'), render: OpenCell },
];

/**
 * The reports to write by call and cut-off, soonest due first, and after
 * them, locked, those whose step has not started yet: listed so the user
 * sees what comes, counted nowhere.
 */
const ReportsSection = ({
  reports,
  upcoming,
}: {
  reports: MyTask[];
  upcoming: MyTask[];
}) => {
  // Built once: a change of language reloads the app.
  const columns = useMemo(reportColumns, []);
  return (
    <SectionCard
      title={translate('Reports to write or approve')}
      description={
        reports.length
          ? translate(
              'Your reports and reviews, soonest due first. A report is written beside the proposal; a review is still written in the portal.',
            )
          : translate(
              'Nothing to write yet: these reports open once the steps they read are in.',
            )
      }
    >
      <div className="flex flex-col gap-4">
        {groupByCall([...reports, ...upcoming], (task) => ({
          callUuid: task.call_uuid,
          callName: task.call_name,
          roundUuid: task.round_uuid,
          roundName: task.round_name,
        })).map((group) => (
          <div key={group.key} className="flex flex-col">
            <CallGroupHeading name="reports" group={group} />
            <SimpleTable columns={columns} rows={group.items} rowKey="key" />
          </div>
        ))}
      </div>
    </SectionCard>
  );
};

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
  <Card>
    <CardContent>
      <NoResult
        icon={<TrayIcon weight="bold" size={24} />}
        title={translate('Nothing is waiting for you')}
        message={translate(
          'Conflict confirmations, invitations and reports appear here as calls give them to you.',
        )}
        actions={
          <AppLink
            to={pageHref('proposals')}
            className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
          >
            <FileTextIcon weight="bold" size={16} />
            {translate('My proposals')}
          </AppLink>
        }
      />
    </CardContent>
  </Card>
);

/**
 * The soonest cut-off of the calls whose panels the user sits on that waits
 * for their availability, answered here in one click; a note for the call's
 * managers is added on the Profile page, where every cut-off is listed.
 */
const NextCutOffCard = ({ row }: { row: ExpertAvailability }) => {
  const answer = useAnswerAvailability({ closeModal: false });
  const sending = answer.isPending ? answer.variables?.available : undefined;
  const send = (available: AvailabilityStatus) =>
    answer.mutate({
      roundUuid: row.round_uuid,
      available,
      // The answer keeps a note given before, if any.
      note: row.expert_note,
    });
  return (
    <SectionCard title={translate('Next cut-off')}>
      <div
        className="flex flex-wrap items-center justify-between gap-3"
        data-testid="next-cutoff"
      >
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-primary">
            {translate(
              'Tell the peer-review office whether you can review for {round} of {call}.',
              { round: row.round_name, call: row.call_name },
            )}
          </span>
          <span className="text-sm text-quaternary">
            {row.round_cutoff_time
              ? `${translate('Cut-off {date}', {
                  date: formatDateTime(row.round_cutoff_time),
                })} · `
              : null}
            <TextLink to={`${pageHref('profile')}#${AVAILABILITY_SECTION_ID}`}>
              {translate('Add a note on your profile')}
            </TextLink>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BaseButton
            label={translate('Not available')}
            variant="secondary"
            size="sm"
            pending={sending === 'unavailable'}
            disabled={sending === 'available'}
            disabledReason={translate('Your answer is being saved.')}
            onClick={() => send('unavailable')}
          />
          <BaseButton
            label={translate('Available')}
            variant="primary"
            size="sm"
            pending={sending === 'available'}
            disabled={sending === 'unavailable'}
            disabledReason={translate('Your answer is being saved.')}
            onClick={() => send('available')}
          />
        </div>
      </div>
    </SectionCard>
  );
};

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
 * confirm, invitations and assignments to answer, reports to write (and,
 * locked, those whose step has not started), and the availability for the
 * next cut-off. Answers are given here, and reports written beside their
 * proposal. Nothing locked counts as work, here or in the sidebar.
 */
export const TasksPage = () => {
  const tasks = useExpertTasks();
  const invitations = invitationsOf(tasks.invitations, tasks.assignments);
  const availability = useMyAvailability();
  // Should the availability fail to load, the page goes without its card.
  const nextCutOff = firstUnanswered(availability.data);
  const upcoming = tasks.upcoming.length ? (
    <ReportsSection reports={[]} upcoming={tasks.upcoming} />
  ) : null;
  return (
    <Page>
      <PageHeader
        title={translate('Your tasks')}
        description={translate(
          'What the calls you serve on are waiting for from you.',
        )}
      />
      <QueryState
        // The page waits for the availability too, so that a cut-off to
        // answer does not take the place of "nothing is waiting" once shown.
        query={{
          isLoading: tasks.isLoading || availability.isLoading,
          isError: tasks.isError,
          refetch: tasks.refetch,
        }}
        errorTitle={translate('Could not load your tasks')}
        isEmpty={!hasExpertWork(tasks) && !nextCutOff}
        empty={
          // Reports not started yet still show: nothing to do, what comes.
          <div className="flex flex-col gap-4">
            <NothingToDo />
            {upcoming}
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
            {tasks.reports.length || tasks.upcoming.length ? (
              <ReportsSection
                reports={tasks.reports}
                upcoming={tasks.upcoming}
              />
            ) : null}
            {nextCutOff ? <NextCutOffCard row={nextCutOff} /> : null}
            {tasks.otherCount ? <OtherWork count={tasks.otherCount} /> : null}
          </div>
        )}
      </QueryState>
    </Page>
  );
};
