import {
  CrownSimpleIcon,
  UserMinusIcon,
  UserSwitchIcon,
} from '@phosphor-icons/react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createElement,
  FC,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CallProposalRole,
  ProposalRoleAssignment,
  proposalProposalsContributionsList,
  proposalProposalsRevokeRoleAssignment,
  proposalProposalsRoleAssignmentCandidatesList,
  proposalProposalsSetRoleLead,
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';

import {
  AccordionCard,
  Badge,
  cn,
  Switch,
  usePageBreakpointDown,
} from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { OWN_ERROR_STATE } from '@/core/queryRetry';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PROPOSAL_FLUSH_TABLE_CLASS } from '@/proposals/flushTable';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown, ActionsMenu } from '@/table/ActionsDropdown';
import { SimpleTable } from '@/table/SimpleTable';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

import {
  moveLeadRefusal,
  revokeHolderRefusal,
} from '../../proposal-roles/access';
import {
  coiStateForOverseers,
  coiStateLabel,
  emptyPoolMessage,
} from '../../proposal-roles/constants';
import {
  MY_PROPOSAL_ROLE_ASSIGNMENTS_KEY,
  proposalRoleAssignmentsKey,
  useEndedProposalRoleAssignments,
  useProposalRoleAssignments,
} from '../../proposal-roles/queries';
import { evaluatorRoleIcons } from '../../proposal-roles/roleIcons';
import { Proposal } from '../../types';
import { contributionStatusLabel } from '../../workflow/constants';
import { proposalWorkflowStatesKey } from '../../workflow/queries';
import { proposalContributionsKey } from '../contributions/queries';
import { ContributionStatusBadge } from '../contributions/StepContributionsSection';
import { sectionOpenProps, useSectionOpenState } from '../sectionOpen';

const AssignEvaluatorDialog = lazyComponent(() =>
  import('./AssignEvaluatorDialog').then((module) => ({
    default: module.AssignEvaluatorDialog,
  })),
);

interface RowActionProps {
  row: ProposalRoleAssignment;
  proposal: Proposal;
  /** Why the viewer may not take this action, when they may not. */
  refusal?: string;
  refetch(): void;
}

const SetLeadAction: FC<RowActionProps> = ({
  row,
  proposal,
  refusal,
  refetch,
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsSetRoleLead({
        path: { uuid: proposal.uuid },
        body: { assignment_uuid: row.uuid },
      }),
    refetch,
    successMessage: translate('{name} is now the lead.', {
      name: row.user_full_name,
    }),
    errorMessage: translate('Unable to mark the lead.'),
  });
  return (
    <ActionItem
      title={translate('Mark as lead')}
      action={() => mutate()}
      disabled={isPending || Boolean(refusal)}
      tooltip={refusal}
      iconNode={<CrownSimpleIcon weight="bold" />}
    />
  );
};

const RevokeAction: FC<RowActionProps> = ({
  row,
  proposal,
  refusal,
  refetch,
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsRevokeRoleAssignment({
        path: { uuid: proposal.uuid },
        body: { assignment_uuid: row.uuid },
      }),
    refetch,
    confirmation: {
      title: translate('Revoke evaluator'),
      body: translate(
        '{name} will no longer be {role} on this proposal, and loses the access the role gave.',
        { name: row.user_full_name, role: row.role_name },
      ),
      options: { forDeletion: true, positiveButton: translate('Revoke') },
    },
    successMessage: translate('The evaluator has been revoked.'),
    errorMessage: translate('Unable to revoke the evaluator.'),
  });
  return (
    <ActionItem
      title={translate('Revoke')}
      action={() => mutate()}
      disabled={isPending || Boolean(refusal)}
      tooltip={refusal}
      iconNode={<UserMinusIcon weight="bold" />}
      className="text-danger"
      iconColor="danger"
    />
  );
};

interface ProposalEvaluatorsSectionProps {
  proposal: Proposal;
  roles: CallProposalRole[];
  /** Whether the viewer may assign, revoke and move the lead. */
  canManage: boolean;
  /**
   * Whether the viewer may change any holder and move any lead, as those
   * overseeing the call do; a peer managing the roles in an assignment step
   * takes neither the lead nor anyone else's role.
   */
  changesAnyHolder: boolean;
  /** The proposal's steps, to tell which contributions a role gave. */
  workflowStates?: ProposalWorkflowStepInstance[];
}

interface RoleSection {
  uuid: string;
  name: string;
  role?: CallProposalRole;
  rows: ProposalRoleAssignment[];
  /** The role's assignments that have ended. */
  ended: ProposalRoleAssignment[];
}

/**
 * One section per role: the call's roles for those who manage them, else
 * the roles the viewer can see held.
 */
export const groupByRole = (
  roles: CallProposalRole[],
  rows: ProposalRoleAssignment[],
  ended: ProposalRoleAssignment[] = [],
): RoleSection[] => {
  const sections: RoleSection[] = roles.map((role) => ({
    uuid: role.uuid,
    name: role.name,
    role,
    rows: [],
    ended: [],
  }));
  for (const row of [...rows, ...ended]) {
    let section = sections.find((s) => s.uuid === row.role_uuid);
    if (!section) {
      section = {
        uuid: row.role_uuid,
        name: row.role_name,
        rows: [],
        ended: [],
      };
      sections.push(section);
    }
    (row.revoked_at ? section.ended : section.rows).push(row);
  }
  return sections;
};

/** "1 of 2 required", for a role whose holder counts are known. */
const holdersSummary = (section: RoleSection) => {
  if (!section.role) return null;
  const { min_holders: min, max_holders: max } = section.role;
  const count = section.rows.length;
  if (count < (min ?? 1)) {
    return {
      label: translate('{count} of {min} required', {
        count,
        min: min ?? 1,
      }),
      complete: false,
    };
  }
  if (max && count >= max) {
    return { label: translate('Complete'), complete: true };
  }
  return null;
};

interface EvaluatorsHeaderProps {
  proposal: Proposal;
  roles: CallProposalRole[];
  sections: RoleSection[];
  canManage: boolean;
  changesAnyHolder: boolean;
  refetch(): void;
}

/**
 * Why a role cannot be assigned on the proposal yet, per role uuid: nobody
 * is eligible for it -- a role held by the proposal's own reviewers, say,
 * before anyone has reviewed it. Asked of the same list the dialog offers,
 * for those who assign; a role anyone may hold is searched, never empty.
 */
const EVALUATED_STATES = ['submitted', 'in_review'];

const useUnassignableReasons = (
  proposal: Proposal,
  sections: RoleSection[],
): Record<string, string> => {
  const pooled = sections.filter(
    (section) => section.role && section.role.eligible_from !== 'any_user',
  );
  const results = useQueries({
    queries: pooled.map((section) => ({
      queryKey: ['proposalRoleCandidates', proposal.uuid, section.uuid],
      queryFn: () =>
        proposalProposalsRoleAssignmentCandidatesList({
          path: { uuid: proposal.uuid },
          query: { role_uuid: section.uuid },
        }).then((response) => response.data ?? []),
      enabled: EVALUATED_STATES.includes(proposal.state),
      refetchOnWindowFocus: false,
    })),
  });
  const reasons: Record<string, string> = {};
  // Decided, withdrawn or cancelled: nobody evaluates it any more.
  if (!EVALUATED_STATES.includes(proposal.state)) {
    sections.forEach((section) => {
      reasons[section.uuid] = translate(
        'The proposal is no longer being evaluated.',
      );
    });
    return reasons;
  }
  pooled.forEach((section, index) => {
    const data = results[index]?.data;
    if (data && data.length === 0) {
      reasons[section.uuid] =
        emptyPoolMessage(section.role.eligible_from) ||
        translate('Nobody is eligible for this role on this proposal yet.');
    }
  });
  return reasons;
};

/**
 * The panel header's way to assign a role, folded or open: one button for
 * a single role, an "Assign" menu naming each of several.
 */
const EvaluatorsHeader: FC<EvaluatorsHeaderProps> = ({
  proposal,
  roles,
  sections,
  canManage,
  changesAnyHolder,
  refetch,
}) => {
  const user = useUser();
  const { openDialog } = useModal();
  // The 44px touch height on a phone, as a table's toolbar buttons have.
  const isPhone = usePageBreakpointDown('sm');
  const counted = sections.filter((section) => section.role);
  const resolveFor = (section: RoleSection) => ({
    proposal,
    roles,
    initialRole: section.uuid,
    leadRefusal: (roleUuid: string) =>
      moveLeadRefusal({
        changesAny: changesAnyHolder,
        userUuid: user?.uuid,
        holders: sections.find((s) => s.uuid === roleUuid)?.rows ?? [],
      }),
    refetch,
  });
  const assignable = canManage ? counted : [];
  const unassignable = useUnassignableReasons(proposal, assignable);
  const roleIcons = evaluatorRoleIcons(roles);
  if (!counted.length) return null;
  return (
    <div
      className="flex flex-wrap items-center justify-end gap-2.5"
      data-testid="evaluators-header"
    >
      {assignable.length === 1 ? (
        <CreateModalButton
          dialog={AssignEvaluatorDialog}
          resolve={resolveFor(assignable[0])}
          size="md"
          buttonSize={isPhone ? 'lg' : 'sm'}
          // Outline: the step's Complete is the page's one primary.
          variant="tertiary"
          title={translate('Assign {role}', { role: assignable[0].name })}
          iconNode={<UserSwitchIcon weight="bold" />}
          disabled={Boolean(unassignable[assignable[0].uuid])}
          disabledReason={unassignable[assignable[0].uuid]}
        />
      ) : assignable.length > 1 ? (
        <ActionsMenu
          side="bottom"
          // Not the "add" toggle: its plus stands for adding something new.
          toggle="labeled"
          toggleClassName=""
          size={isPhone ? 'lg' : 'md'}
          label={
            <>
              <UserSwitchIcon weight="bold" size={20} />
              {translate('Assign')}
            </>
          }
        >
          {assignable.map((section) => (
            <ActionItem
              key={section.uuid}
              title={section.name}
              iconNode={createElement(roleIcons[section.uuid], {
                weight: 'bold',
              })}
              disabled={Boolean(unassignable[section.uuid])}
              tooltip={unassignable[section.uuid]}
              action={() =>
                openDialog(AssignEvaluatorDialog, {
                  resolve: resolveFor(section),
                  size: 'md',
                })
              }
            />
          ))}
        </ActionsMenu>
      ) : null}
    </div>
  );
};

const isSubmitted = (contribution: StepContribution) =>
  contribution.status === 'submitted' && Boolean(contribution.submitted_at);

/**
 * The assignment, among one person's assignments in a role (current and
 * ended, oldest first), that a contribution of theirs belongs to. The backend
 * keeps one slot per step and person, and reopens it when the role is given
 * again, so the slot's own times decide: a submitted contribution belongs to
 * the assignment held when it was submitted, else the latest one given before
 * it; one not submitted -- pending, declined, expired -- to the latest
 * assignment only. No decline time is exposed, so a decline made before the
 * role was given again shows on the latest row, not the one it was made under.
 */
const ownerOf = (
  contribution: StepContribution,
  held: ProposalRoleAssignment[],
) => {
  const latest = held[held.length - 1];
  if (!isSubmitted(contribution)) return latest;
  const at = Date.parse(contribution.submitted_at);
  const givenBefore = held.filter((a) => Date.parse(a.created) <= at);
  return (
    givenBefore.find((a) => !a.revoked_at || at < Date.parse(a.revoked_at)) ??
    givenBefore[givenBefore.length - 1] ??
    held[0]
  );
};

/**
 * What a holder contributed to the steps their role works on: as the step's
 * contributor, or by filling in the completer's form of a step the role
 * completes and nobody contributes to. Each contribution is credited to one
 * of the person's assignments in the role only (see `ownerOf`).
 */
export const contributionsOf = (
  row: ProposalRoleAssignment,
  section: Pick<RoleSection, 'rows' | 'ended'>,
  contributions: StepContribution[],
  steps: ProposalWorkflowStepInstance[],
) => {
  const all = [...section.rows, ...section.ended];
  if (!all.some((other) => other.uuid === row.uuid)) all.push(row);
  const held = all
    .filter(
      (other) =>
        other.user_uuid === row.user_uuid && other.role_uuid === row.role_uuid,
    )
    .sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
  return contributions.flatMap((contribution) => {
    const step = steps.find((s) => s.uuid === contribution.proposal_step_uuid);
    const stepRole =
      step?.contributor_proposal_role_uuid ??
      step?.completer_proposal_role_uuid;
    if (
      !step ||
      contribution.contributor_uuid !== row.user_uuid ||
      stepRole !== row.role_uuid
    ) {
      return [];
    }
    return ownerOf(contribution, held)?.uuid === row.uuid
      ? [{ contribution, step }]
      : [];
  });
};

/**
 * When, by whom and why an assignment ended, in one cell so a phone shows it
 * beside the evaluator. The backend gives no reason for one ended by hand.
 */
const endedCell = (row: ProposalRoleAssignment) => {
  const reason = row.approval_reason || row.revoked_reason;
  return (
    <div className="flex flex-col">
      <span>
        <span className="page-sm:whitespace-nowrap">
          {formatDateTime(row.revoked_at)}
        </span>
        {row.revoked_by_full_name && (
          <>
            {' · '}
            <span>{row.revoked_by_full_name}</span>
          </>
        )}
      </span>
      {reason ? (
        <span
          className="line-clamp-2 break-words text-quaternary"
          title={reason}
        >
          {reason}
        </span>
      ) : (
        <span className="text-quaternary">{translate('Revoked manually')}</span>
      )}
    </div>
  );
};

const coiCell = (
  row: ProposalRoleAssignment,
  overseeing: boolean,
  viewerUuid: string | undefined,
) => {
  // Those overseeing the proposal are told what to do about it; the holder
  // reading their own row, where they stand.
  const label = overseeing ? coiStateForOverseers(row) : coiStateLabel(row);
  // Another holder's conflict-of-interest state is not shown to a holder.
  if (row.coi_confirmation_required === null) return null;
  if (row.has_standing_conflict) {
    return (
      <Badge variant="danger" size="sm" shape="pill" tone="outline">
        {label}
      </Badge>
    );
  }
  // On a call that requires contracts, the role gives nothing until one is
  // signed, and the confirmation waits for it too. Only the holder reading
  // their own row is waiting for *their* contract: anyone else who sees the
  // row (a manager, staff or support, whether or not they may change it)
  // reads that the holder has none.
  if (row.awaits_expert_contract) {
    const own = Boolean(viewerUuid) && row.user_uuid === viewerUuid;
    return (
      <Badge variant="warning" size="sm" shape="pill" tone="outline">
        {own
          ? translate('Waiting for your contract')
          : translate('No signed contract: no access')}
      </Badge>
    );
  }
  return row.awaits_coi_confirmation ? (
    <Badge variant="warning" size="sm" shape="pill" tone="outline">
      {label}
    </Badge>
  ) : (
    <span className="text-quaternary">{label}</span>
  );
};

interface EndedHoldersTableProps {
  section: RoleSection;
  contributions: StepContribution[];
  /** Whether the contributions could not be read, and how to try again. */
  contributionsErred: boolean;
  reloadContributions(): void;
  workflowStates: ProposalWorkflowStepInstance[];
}

/** Who held one role before: when, by whom and why it ended, and their work. */
const EndedHoldersTable: FC<EndedHoldersTableProps> = ({
  section,
  contributions,
  contributionsErred,
  reloadContributions,
  workflowStates,
}) => {
  const contributionColumn: Column<ProposalRoleAssignment> = {
    title: translate('Contribution'),
    render: ({ row }) => {
      const made = contributionsOf(row, section, contributions, workflowStates);
      if (made.length === 1) {
        return (
          <ContributionStatusBadge
            contribution={made[0].contribution}
            stepActive={made[0].step.status === 'active'}
          />
        );
      }
      // Several steps: one line of statuses, as a badge each would not fit.
      const labels = made.map(({ contribution, step }) => ({
        step: contribution.step_name,
        status: contributionStatusLabel(
          contribution.status,
          step.status === 'active',
        ),
      }));
      return renderFieldOrDash(
        labels.length ? (
          <span title={labels.map((l) => `${l.step}: ${l.status}`).join(', ')}>
            {labels.map((l) => l.status).join(', ')}
          </span>
        ) : null,
      );
    },
  };
  const columns: Column<ProposalRoleAssignment>[] = [
    {
      title: translate('Evaluator'),
      className: 'ps-4',
      headerClassName: 'ps-4',
      render: ({ row }) => (
        <div className="flex flex-col">
          <span>{row.user_full_name}</span>
          {row.user_email && (
            // An address has no spaces to break at: on a phone it would push
            // the other columns out of view.
            <span className="text-quaternary page-max-sm:[overflow-wrap:anywhere]">
              {row.user_email}
            </span>
          )}
        </div>
      ),
    },
    // Unread contributions are not shown as none: the error says so below.
    ...(contributionsErred ? [] : [contributionColumn]),
    {
      title: translate('Ended'),
      render: ({ row }) => endedCell(row),
    },
  ];
  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-secondary">
      <div className="flex min-h-10 items-center border-b border-secondary px-4 text-sm font-medium">
        {translate('{role}: ended assignments', { role: section.name })}
      </div>
      <SimpleTable columns={columns} rows={section.ended} />
      {contributionsErred && (
        <LoadingErred
          className="border-t border-secondary p-4"
          message={translate('Unable to load what they contributed.')}
          loadData={reloadContributions}
        />
      )}
    </div>
  );
};

interface RoleHoldersTableProps {
  proposal: Proposal;
  section: RoleSection;
  /** When the holders were last read; a new value shows them again. */
  version: number;
  canManage: boolean;
  changesAnyHolder: boolean;
  refetch(): void;
}

/** The holders of one role, from the assignments already read. */
const RoleHoldersTable: FC<RoleHoldersTableProps> = ({
  proposal,
  section,
  version,
  canManage,
  changesAnyHolder,
  refetch,
}) => {
  const user = useUser();
  const summary = holdersSummary(section);
  const rowsRef = useRef(section.rows);
  rowsRef.current = section.rows;
  const filter = useMemo(() => ({ version }), [version]);
  const fetchData = useCallback(
    () =>
      Promise.resolve({
        rows: rowsRef.current,
        resultCount: rowsRef.current.length,
      }),
    [],
  );
  const tableProps = useTable({
    table: `ProposalEvaluators-${proposal.uuid}-${section.uuid}`,
    fetchData,
    filter,
  });

  const columns: Column<ProposalRoleAssignment>[] = [
    {
      title: translate('Evaluator'),
      render: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-primary">{row.user_full_name}</span>
          {row.user_email && (
            <span className="text-quaternary">{row.user_email}</span>
          )}
        </div>
      ),
    },
    ...(section.role?.allows_lead || section.rows.some((row) => row.is_lead)
      ? [
          {
            title: translate('Role'),
            width: '125px',
            render: ({ row }) => (
              <Badge
                variant={row.is_lead ? 'info' : 'neutral'}
                size="sm"
                shape="pill"
                tone="outline"
              >
                {row.is_lead ? translate('Lead') : section.name}
              </Badge>
            ),
          },
        ]
      : []),
    {
      title: translate('Conflict of interest'),
      render: ({ row }) =>
        renderFieldOrDash(coiCell(row, canManage, user?.uuid)),
    },
    {
      title: translate('Assigned in'),
      render: ({ row }) =>
        renderFieldOrDash(
          row.assigned_in_step_name ??
            (row.assigned_by_full_name
              ? translate('By {name}', { name: row.assigned_by_full_name })
              : null),
        ),
    },
  ];

  return (
    <Table<ProposalRoleAssignment>
      {...tableProps}
      // Framed, but without the card's inner inset: the rows run to the
      // frame, as the other tables on the proposal page do. The frame is the
      // table's edge, so the header band opens it and no second rule closes it.
      className={cn(
        PROPOSAL_FLUSH_TABLE_CLASS,
        '[&>[data-slot=card-content]]:[--card-padding-y:0px]',
        '[&_[data-slot=table-responsive]]:border-b-0',
        // A slim title band, edge to edge, its text on the cells' inset.
        '[&>[data-slot=card-header]]:[--card-header-mx:0px] [&>[data-slot=card-header]]:[--card-header-px:var(--table-edge-px)]',
      )}
      // As tall as its few holders, not the 300px floor of a page's table.
      minHeight="auto"
      columns={columns}
      verboseName={translate('holders of {role}', { role: section.name })}
      // The role names its table in the table's own bordered header, as a
      // nested table's title does elsewhere; how many hold it is a badge.
      title={
        <span className="inline-flex items-center gap-2">
          {section.name}
          {summary && (
            <Badge
              variant={summary.complete ? 'success' : 'warning'}
              size="sm"
              shape="pill"
              tone="outline"
            >
              {summary.label}
            </Badge>
          )}
        </span>
      }
      titleClassName="text-sm font-medium"
      headerClassName="min-h-10 py-0 [&_[data-slot=card-toolbar]]:[--card-toolbar-my:6px]"
      hideRefresh
      hasPagination={false}
      placeholderHasRetry={false}
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown
                row={row}
                refetch={refetch}
                actions={[
                  section.role?.allows_lead && !row.is_lead
                    ? ({ row }) => (
                        <SetLeadAction
                          row={row}
                          proposal={proposal}
                          refusal={moveLeadRefusal({
                            changesAny: changesAnyHolder,
                            userUuid: user?.uuid,
                            holders: section.rows,
                            to: row,
                          })}
                          refetch={refetch}
                        />
                      )
                    : null,
                  ({ row }) => (
                    <RevokeAction
                      row={row}
                      proposal={proposal}
                      refusal={revokeHolderRefusal({
                        changesAny: changesAnyHolder,
                        userUuid: user?.uuid,
                        holder: row,
                      })}
                      refetch={refetch}
                    />
                  ),
                ].filter(Boolean)}
              />
            )
          : undefined
      }
    />
  );
};

// On a phone the title and the caret keep the first line and the controls get
// a row of their own below, as a table's toolbar does under its title.
const PHONE_HEADER_LAYOUT = cn(
  'page-max-sm:[&>[data-slot=accordion-card-header]]:flex-wrap',
  'page-max-sm:[&>[data-slot=accordion-card-header]>button]:flex-1',
  'page-max-sm:[&>[data-slot=accordion-card-header]>div]:contents',
  'page-max-sm:[&>[data-slot=accordion-card-header]>div>button]:self-start',
  'page-max-sm:[&>[data-slot=accordion-card-header]>div>div]:order-last',
  'page-max-sm:[&>[data-slot=accordion-card-header]>div>div]:w-full',
  'page-max-sm:[&>[data-slot=accordion-card-header]>div>div]:pt-3',
);

/**
 * Who holds the call's evaluator roles on the proposal -- its rapporteurs,
 * say -- one section per role, with their conflict-of-interest state. Never
 * shown to the applicant team: holders are not part of it.
 */
export const ProposalEvaluatorsSection: FC<ProposalEvaluatorsSectionProps> = ({
  proposal,
  roles,
  canManage,
  changesAnyHolder,
  workflowStates = [],
}) => {
  const openState = useSectionOpenState();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, dataUpdatedAt } =
    useProposalRoleAssignments(proposal.uuid);
  // The history is for those overseeing the call, not for a fellow evaluator.
  const [endedToggled, setEndedToggled] = useState(false);
  const showEnded = changesAnyHolder && endedToggled;
  const history = useEndedProposalRoleAssignments(proposal.uuid, showEnded);
  // A query of its own, not the page's shared list: that one reads a failure
  // as no contributions, and an ended row must not say "none" when unknown.
  // Under the list's key, so invalidating the list refreshes it too.
  const endedContributions = useQuery({
    queryKey: [...proposalContributionsKey(proposal.uuid), 'ended'],
    queryFn: () =>
      proposalProposalsContributionsList({
        path: { uuid: proposal.uuid },
      }).then((response) => response.data ?? []),
    enabled: showEnded,
    refetchOnWindowFocus: false,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

  // The assignment step's gate depends on the holders, so the step actions
  // re-read the workflow after every change; and the viewer may have been
  // given or lost a role of their own.
  const refetch = useCallback(() => {
    for (const queryKey of [
      proposalRoleAssignmentsKey(proposal.uuid),
      proposalWorkflowStatesKey(proposal.uuid),
      proposalContributionsKey(proposal.uuid),
      [MY_PROPOSAL_ROLE_ASSIGNMENTS_KEY],
    ]) {
      queryClient.invalidateQueries({ queryKey });
    }
  }, [queryClient, proposal.uuid]);

  const ended = showEnded ? history.data : undefined;
  const sections = useMemo(
    () => groupByRole(roles, data ?? [], ended),
    [roles, data, ended],
  );

  let content;
  if (isLoading) {
    content = <p className="text-quaternary mb-0">{translate('Loading...')}</p>;
  } else if (isError) {
    content = (
      <p className="text-quaternary mb-0">
        {translate('You cannot see who evaluates this proposal.')}
      </p>
    );
  } else if (!sections.length) {
    content = (
      <p className="text-quaternary mb-0">
        {translate('The call has no evaluator roles.')}
      </p>
    );
  } else {
    content = sections.map((section) => (
      <section
        key={section.uuid}
        className="mb-4 last:mb-0"
        data-testid={`evaluator-role-${section.uuid}`}
      >
        <RoleHoldersTable
          proposal={proposal}
          section={section}
          version={dataUpdatedAt}
          canManage={canManage}
          changesAnyHolder={changesAnyHolder}
          refetch={refetch}
        />
        {section.ended.length > 0 && (
          <EndedHoldersTable
            section={section}
            contributions={endedContributions.data ?? []}
            contributionsErred={endedContributions.isError}
            reloadContributions={() => endedContributions.refetch()}
            workflowStates={workflowStates}
          />
        )}
      </section>
    ));
  }

  return (
    <AccordionCard
      id="step-evaluators"
      className={PHONE_HEADER_LAYOUT}
      title={translate('Evaluators')}
      subtitle={translate(
        'Who evaluates the proposal in the call’s evaluator roles. The applicant does not see them.',
      )}
      actions={
        isLoading || isError ? undefined : (
          <div className="flex items-center gap-4 whitespace-nowrap page-max-sm:flex-wrap">
            {changesAnyHolder && (
              <Switch
                // The card's header is bold, and the label would take it on.
                className="font-normal"
                label={translate('Show ended')}
                checked={endedToggled}
                onCheckedChange={setEndedToggled}
              />
            )}
            <EvaluatorsHeader
              proposal={proposal}
              roles={roles}
              sections={sections}
              canManage={canManage}
              changesAnyHolder={changesAnyHolder}
              refetch={refetch}
            />
          </div>
        )
      }
      {...sectionOpenProps(openState, 'step-evaluators', true)}
    >
      {showEnded && history.isLoading && (
        <p className="text-quaternary">{translate('Loading...')}</p>
      )}
      {showEnded && history.isError && (
        <p className="text-quaternary">
          {translate('Unable to load ended assignments.')}
        </p>
      )}
      {ended?.length === 0 && (
        <p className="text-quaternary">
          {translate('No evaluator assignment has ended on this proposal.')}
        </p>
      )}
      {content}
    </AccordionCard>
  );
};
