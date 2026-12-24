import {
  ArrowCounterClockwiseIcon,
  ArrowUUpLeftIcon,
  CalendarPlusIcon,
  CheckIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
  PlusIcon,
  SealCheckIcon,
  ShareFatIcon,
  XIcon,
} from '@phosphor-icons/react';
import {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AwardedResource,
  ProposalRun,
  proposalProposalsAcceptContribution,
  proposalProposalsDeclineContribution,
  proposalProposalsDelegateContribution,
  ProposalWorkflowStepInstance,
  RequestedResource,
  StepContribution,
  StepContributionWithAnswers,
} from 'waldur-js-client';

import {
  answeredQuestions,
  ApproveContributionActions,
  awaitsApproval,
  ContributionApprovals,
  contributionTitle,
  getRecommendableComponents,
  getRequestedLines,
  isContributionOpen,
  isContributionWorkOpen,
  offeringsToPickFor,
  questionNotes,
  ReopenedNotice,
  StandingBadge,
  StepAnswerList,
  useAssessmentActions,
  verdictOf,
} from 'waldur-proposals';
import {
  AccordionCard,
  AlertItem,
  Badge,
  BaseButton,
  cn,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { formatDate, formatDateTime, formatRelative } from '@/core/dateUtils';
import { formatUsageValue } from '@/core/formatNumber';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { AmountsComparison } from '@/proposals/AmountsComparison';
import { useArchivedCallReason } from '@/proposals/archivedCall';
import { useAwardedResources } from '@/proposals/awardedResources';
import { CoiDeclaration } from '@/proposals/coi-declaration/CoiDeclaration';
import { PROPOSAL_FLUSH_TABLE_CLASS } from '@/proposals/flushTable';
import { Proposal } from '@/proposals/types';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';
import {
  contributionStatusHint,
  contributionStatusLabel,
} from '@/proposals/workflow/constants';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';

import { isResponseStep } from '../inputs/queries';
import { useProposalRuns } from '../postAwardQueries';
import { sectionOpenProps, useSectionOpenState } from '../sectionOpen';
import { StepChecklistSection } from '../StepChecklistSection';

import { actsAsOutsider, ContributionActLock } from './ContributionActLock';
import { hasDeadlineToExtend } from './contributionDeadlines';
import { ContributionOutcomeBadge } from './ContributionOutcomeBadge';
import {
  proposalContributionsKey,
  useProposalContributions,
  useStepContributionAnswers,
} from './queries';
import { reopeningMode } from './reopening';
import { RunAskedOfOffering } from './RunAskedOfOffering';
import { useOverseesContributions } from './useOverseesContributions';

const SubmitContributionDialog = lazyComponent(() =>
  import('./SubmitContributionDialog').then((module) => ({
    default: module.SubmitContributionDialog,
  })),
);

const DelegateContributionDialog = lazyComponent(() =>
  import('./DelegateContributionDialog').then((module) => ({
    default: module.DelegateContributionDialog,
  })),
);

const ReopenContributionDialog = lazyComponent(() =>
  import('./ReopenContributionDialog').then((module) => ({
    default: module.ReopenContributionDialog,
  })),
);

const ExtendApprovalDialog = lazyComponent(() =>
  import('./ExtendApprovalDialog').then((module) => ({
    default: module.ExtendApprovalDialog,
  })),
);

const ExtendContributionDialog = lazyComponent(() =>
  import('./ExtendContributionDialog').then((module) => ({
    default: module.ExtendContributionDialog,
  })),
);

/**
 * Who the slot is handed to, as the viewer may know it: awaiting their
 * answer while pending.
 */
const delegationLine = (contribution: StepContribution): string | null => {
  if (!contribution.delegate_full_name) return null;
  if (contribution.can_accept) {
    return translate('Handed to you; accept it to fill it in.');
  }
  return contribution.status === 'pending'
    ? translate('Handed to {name}, awaiting their answer', {
        name: contribution.delegate_full_name,
      })
    : translate('Handed to {name}', {
        name: contribution.delegate_full_name,
      });
};

/** Accepting, declining and taking back a handed-on slot, in place. */
const useDelegationActions = (
  proposal: Proposal,
  contribution: StepContribution,
  refetch?: () => void,
) => {
  const invalidateQueries = [
    { queryKey: proposalContributionsKey(proposal.uuid) },
    { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
  ];
  const path = { uuid: proposal.uuid };
  const accept = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsAcceptContribution({
        path,
        body: {
          contribution_uuid: contribution.uuid,
          confirm_no_conflict: true,
        },
      }),
    confirmation: {
      title: translate('Accept the contribution'),
      body: contribution.coi_declaration_text ? (
        <>
          <p>{translate('You take this contribution over and fill it in.')}</p>
          <CoiDeclaration
            text={contribution.coi_declaration_text}
            fallback={null}
          />
        </>
      ) : (
        translate(
          'You take this contribution over and fill it in. You confirm that you have no conflict of interest with the proposal.',
        )
      ),
    },
    successMessage: translate('The contribution is yours to fill in.'),
    errorMessage: translate('Unable to accept the contribution.'),
    closeModal: false,
    refetch,
    invalidateQueries,
  });
  const decline = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsDeclineContribution({
        path,
        body: { contribution_uuid: contribution.uuid },
      }),
    confirmation: {
      title: translate('Decline the contribution'),
      body: translate(
        'The contribution goes back to whoever handed it to you, who is told.',
      ),
    },
    successMessage: translate('The contribution is handed back.'),
    errorMessage: translate('Unable to decline the contribution.'),
    closeModal: false,
    refetch,
    invalidateQueries,
  });
  const takeBack = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsDelegateContribution({
        path,
        body: { contribution_uuid: contribution.uuid, user_uuid: null },
      }),
    confirmation: {
      title: translate('Take the contribution back'),
      body: translate(
        'The person it is handed to can no longer fill it in, and is told. What they wrote stays.',
      ),
    },
    successMessage: translate('The contribution is taken back.'),
    errorMessage: translate('Unable to take the contribution back.'),
    closeModal: false,
    refetch,
    invalidateQueries,
  });
  return { accept, decline, takeBack };
};

interface ContributionUi {
  editing?: boolean;
  unlocked?: boolean;
}

const STATUS_VARIANTS: Record<string, 'neutral' | 'info' | 'success'> = {
  pending: 'neutral',
  accepted: 'info',
  submitted: 'success',
};

interface ContributionCardProps {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
  answers?: StepContributionWithAnswers;
  /** The proposal's steps, to tell whether it still stands in this one's stage. */
  workflowStates?: ProposalWorkflowStepInstance[];
  /** What the proposal asks of the contribution's offering, when it is one
   *  offering's to make. */
  requested?: RequestedResource[];
  /** The extension or final report the step belongs to, with what the
   *  offering was awarded: what the run asks replaces the request. */
  run?: ProposalRun;
  awarded?: AwardedResource[];
  refetch?(): void;
  /** Whether the form is open, and whether an outsider unlocked the row:
   *  set from the row's actions menu, read in its details. */
  ui: ContributionUi;
  setUi(ui: ContributionUi): void;
}

/**
 * What the one who fills the contribution is asked to do: the step's own
 * description of the work (or, without one, a plain line for it), then
 * answering the step's form where it has one and submitting an outcome.
 */
const ContributionGuidance: FC<{
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
  hasForm: boolean;
}> = ({ step, contribution, hasForm }) => {
  const outcomes = step.contribution_outcomes ?? [];
  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg bg-secondary p-3"
      data-testid="contribution-guidance"
    >
      <div className="font-semibold">{translate('What is asked of you')}</div>
      <p className="mb-0 text-secondary whitespace-pre-line">
        {step.step_description ||
          (contribution.is_per_offering && contribution.offering_name
            ? translate(
                'Assess whether this proposal can be served by {offering}.',
                { offering: contribution.offering_name },
              )
            : translate('Give your assessment of this proposal.'))}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-quaternary text-xs">
          {hasForm
            ? translate('Fill in the form, then submit one of:')
            : translate('Submit one of:')}
        </span>
        {outcomes.map((outcome) => (
          <ContributionOutcomeBadge key={outcome} outcome={outcome} />
        ))}
      </div>
    </div>
  );
};

/**
 * How the viewer may reopen a submitted contribution, if they may: whoever
 * oversees it. The backend decides again.
 */
const useReopeningMode = (
  proposal: Proposal,
  step: ProposalWorkflowStepInstance,
  contribution: StepContribution,
  workflowStates: ProposalWorkflowStepInstance[] | undefined,
) => {
  const oversees = useOverseesContributions(proposal);
  return oversees &&
    contribution.status === 'submitted' &&
    !contribution.review_uuid
    ? reopeningMode(
        proposal,
        step,
        workflowStates ?? [step],
        contribution.stands,
      )
    : null;
};

/** Who submitted it, or when it was submitted or is due, as the viewer may
 *  know it: who is named only to those who may know it; the applicant is
 *  told no more than when. */
const submissionLine = (contribution: StepContribution): string | null =>
  !contribution.reopening?.is_being_revised &&
  contribution.is_per_offering &&
  contribution.status === 'submitted' &&
  contribution.contributor_uuid &&
  contribution.contributor_full_name
    ? translate('Submitted by {name}', {
        name: contribution.contributor_full_name,
      })
    : contribution.submitted_at
      ? translate('Submitted {time}', {
          time: formatRelative(contribution.submitted_at),
        })
      : contribution.is_extended
        ? translate('Due {date}, extended from {deadline}', {
            date: formatDateTime(contribution.due_at),
            deadline: formatDateTime(contribution.step_deadline),
          })
        : contribution.due_at
          ? translate('Due {date}', { date: formatDate(contribution.due_at) })
          : null;

export const ContributionStatusBadge: FC<{
  contribution: StepContribution;
  stepActive: boolean;
  /** Whether others still have to approve it. */
  awaitingApproval?: boolean;
}> = ({ contribution, stepActive, awaitingApproval }) => {
  if (awaitingApproval) {
    return (
      <Badge variant="warning" size="sm" shape="pill" tone="outline">
        {translate('Awaiting approval')}
      </Badge>
    );
  }
  if (contribution.reopening?.is_being_revised) {
    return (
      <Badge variant="warning" size="sm" shape="pill" tone="outline">
        {translate('Being revised')}
      </Badge>
    );
  }
  return (
    <Badge
      variant={STATUS_VARIANTS[contribution.status] ?? 'neutral'}
      size="sm"
      shape="pill"
      tone="outline"
      tooltip={
        contributionStatusHint(contribution.status, stepActive) || undefined
      }
    >
      {contributionStatusLabel(contribution.status, stepActive)}
    </Badge>
  );
};

/** What the proposal asks of the offering, as the resource requests' own
 *  expanded row lists it: a heading, then one label and amount per line. */
const RequestedAmounts: FC<{ requested: RequestedResource[] }> = ({
  requested,
}) => {
  const lines = requested.flatMap((row) =>
    getRequestedLines(
      row.limits as Record<string, number>,
      row.requested_offering?.components,
    ),
  );
  if (!lines.length) return null;
  return (
    <div data-testid="contribution-requested">
      <h6 className="mb-2.5">{translate('Requested amounts')}</h6>
      <PropertyList variant="summary" termWidth="175px">
        {lines.map((line, index) => (
          <PropertyItem
            key={`${line.key}-${index}`}
            label={line.label}
            value={[formatUsageValue(line.amount), line.unit]
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </PropertyList>
    </div>
  );
};

/** What the offering's team recommended, beside what was requested. */
const RecommendedAmounts: FC<{
  requested: RequestedResource[];
  contribution: StepContribution;
}> = ({ requested, contribution }) => {
  const components = getRecommendableComponents(
    requested,
    contribution.requested_offering_uuid,
  );
  return (
    <div data-testid="contribution-recommended">
      <AmountsComparison
        id={`contribution-${contribution.uuid}`}
        components={components.map(({ component }) => component)}
        requested={Object.fromEntries(
          components.map(({ component, requested: amount }) => [
            component.type,
            amount,
          ]),
        )}
        recommended={contribution.recommended_limits}
      />
    </div>
  );
};

/** What the viewer may do with a contribution, and the mutations doing it:
 *  shared by its row's actions menu and its details. */
const useContributionActions = ({
  proposal,
  step,
  contribution,
  workflowStates,
  refetch,
  ui,
}: Pick<
  ContributionCardProps,
  'proposal' | 'step' | 'contribution' | 'workflowStates' | 'refetch' | 'ui'
>) => {
  const archived = useArchivedCallReason(step);
  const { openDialog } = useModal();
  const reopening = useReopeningMode(
    proposal,
    step,
    contribution,
    workflowStates,
  );
  const oversees = useOverseesContributions(proposal);
  const editing = Boolean(ui.editing);
  // Off the slot's team -- a call manager, staff -- its own actions stay
  // locked until unlocked on purpose, as the applicant's form does.
  const viewer = useUser();
  const outsider = actsAsOutsider(viewer, contribution);
  const unlocked = Boolean(ui.unlocked);
  const locked = outsider && !unlocked;
  const canDelegate = contribution.can_delegate && !locked;
  const { accept, decline, takeBack } = useDelegationActions(
    proposal,
    contribution,
    refetch,
  );
  const assessment = useAssessmentActions(proposal, contribution, refetch);
  const delegation = delegationLine(contribution);
  const title = contributionTitle(contribution);
  const isOpen = isContributionOpen(step, contribution);
  const stepActive = step.status === 'active';
  // An applicant's step is given more time as a whole, not per contribution.
  const canExtend =
    oversees &&
    stepActive &&
    step.kind !== 'applicant_action' &&
    hasDeadlineToExtend(contribution);
  const fillable = contribution.can_fill && isOpen && !locked;
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  // Submitting closes the form: what was answered is shown read-only.
  const showForm = editing && hasForm && fillable;
  const canTakeBackOwn =
    contribution.is_additional &&
    isOpen &&
    stepActive &&
    viewer?.uuid === contribution.contributor_uuid;
  return {
    assessment,
    canTakeBackOwn,
    archived,
    openDialog,
    reopening,
    canExtend,
    canExtendApprovals: oversees && stepActive,
    editing,
    outsider,
    unlocked,
    canDelegate,
    accept,
    decline,
    takeBack,
    delegation,
    title,
    isOpen,
    fillable,
    hasForm,
    showForm,
  };
};

const ContributionDetails: FC<ContributionCardProps> = ({
  proposal,
  step,
  contribution,
  answers,
  workflowStates,
  requested,
  run,
  awarded,
  refetch,
  ui,
  setUi,
}) => {
  const {
    delegation,
    title,
    isOpen,
    showForm,
    outsider,
    unlocked,
    fillable,
    hasForm,
    archived,
    openDialog,
    canExtendApprovals,
  } = useContributionActions({
    proposal,
    step,
    contribution,
    workflowStates,
    refetch,
    ui,
  });
  const questions = answeredQuestions(answers?.answers);

  return (
    // The row's details: its header facts are the row's cells.
    <div className="flex flex-col gap-2.5" data-testid="contribution-details">
      {delegation && (
        <div className="text-quaternary" data-testid="contribution-delegate">
          {delegation}
        </div>
      )}
      {contribution.is_picked && contribution.picked_by_full_name && (
        <div className="text-quaternary" data-testid="contribution-picked">
          {translate('Picked by {name} {time}', {
            name: contribution.picked_by_full_name,
            time: formatRelative(contribution.picked_at),
          })}
        </div>
      )}
      {run && awarded ? (
        <RunAskedOfOffering
          offeringName={contribution.offering_name || title}
          run={run}
          awarded={awarded}
        />
      ) : requested?.length &&
        Object.keys(contribution.recommended_limits ?? {}).length ? (
        <RecommendedAmounts requested={requested} contribution={contribution} />
      ) : requested?.length ? (
        <RequestedAmounts requested={requested} />
      ) : null}

      {fillable && (
        <ContributionGuidance
          step={step}
          contribution={contribution}
          hasForm={hasForm}
        />
      )}

      <ReopenedNotice reopening={contribution.reopening} />

      {/* What the team said, as label and value: the summary leaves out
          what they did not write. */}
      {(contribution.conditions || contribution.comment) && (
        <PropertyList variant="summary" termWidth="175px">
          <PropertyItem
            label={translate('Conditions')}
            value={contribution.conditions}
            valueClass="whitespace-pre-line"
          />
          <PropertyItem
            label={translate('Comment')}
            value={contribution.comment}
            valueClass="whitespace-pre-line"
          />
        </PropertyList>
      )}

      {!showForm && <StepAnswerList answers={answers?.answers} />}

      {showForm && (
        <StepChecklistSection
          proposal={proposal}
          step={step}
          canEdit={fillable}
          contributionUuid={contribution.uuid}
          notes={questionNotes(contribution)}
          embedded
        />
      )}

      <ContributionApprovals
        contribution={contribution}
        questions={questions}
        renderAction={(approval) =>
          canExtendApprovals && approval.status === 'pending' ? (
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Extend deadline')}
              disabled={!!archived}
              disabledReason={archived}
              onClick={() =>
                openDialog(ExtendApprovalDialog, {
                  resolve: { proposal, approval, refetch },
                })
              }
            />
          ) : null
        }
      />
      <ApproveContributionActions
        proposal={proposal}
        contribution={contribution}
        title={step.step_name}
        questions={questions}
        disabledReason={archived || undefined}
        refetch={refetch}
      />

      {outsider &&
        ((contribution.can_fill && isOpen) || contribution.can_delegate) && (
          <ContributionActLock
            contribution={contribution}
            unlocked={unlocked}
            onChange={(next) => setUi({ ...ui, unlocked: next })}
          />
        )}

      {/* The form's own buttons stay with it; the row's other actions are
          in its menu. */}
      {fillable && (
        <div className="flex justify-end gap-2.5">
          {hasForm && (
            <BaseButton
              variant="tertiary"
              label={
                ui.editing ? translate('Close form') : translate('Fill in form')
              }
              iconNode={<PencilSimpleIcon weight="bold" />}
              onClick={() => setUi({ ...ui, editing: !ui.editing })}
              disabled={!!archived}
              disabledReason={archived}
            />
          )}
          <BaseButton
            variant="primary"
            label={translate('Submit contribution')}
            disabled={!!archived}
            disabledReason={archived}
            iconNode={<PaperPlaneTiltIcon weight="bold" />}
            onClick={() =>
              openDialog(SubmitContributionDialog, {
                resolve: { proposal, step, contribution, title, refetch },
              })
            }
          />
        </div>
      )}
    </div>
  );
};

/** The contribution's actions, in its row's menu. */
const ContributionRowActions: FC<
  Pick<
    ContributionCardProps,
    | 'proposal'
    | 'step'
    | 'contribution'
    | 'workflowStates'
    | 'refetch'
    | 'ui'
    | 'setUi'
  >
> = (props) => {
  const { proposal, step, contribution, refetch } = props;
  const {
    archived,
    openDialog,
    reopening,
    canExtend,
    canDelegate,
    accept,
    decline,
    takeBack,
    title,
    assessment,
    canTakeBackOwn,
  } = useContributionActions(props);
  const items: ReactNode[] = [];
  const disabled = Boolean(archived);
  const tooltip = archived || undefined;
  if (contribution.can_pick) {
    items.push(
      <ActionItem
        key="pick"
        title={translate('Pick this assessment')}
        iconNode={<SealCheckIcon weight="bold" />}
        action={() => assessment.pick.mutate()}
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
  }
  if (contribution.can_add_assessment) {
    items.push(
      <ActionItem
        key="add-assessment"
        title={translate('Add your own assessment')}
        iconNode={<PlusIcon weight="bold" />}
        action={() => assessment.add.mutate()}
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
  }
  if (canTakeBackOwn) {
    items.push(
      <ActionItem
        key="take-back-own"
        title={translate('Take back your assessment')}
        iconNode={<XIcon weight="bold" />}
        action={() => assessment.takeBackOwn.mutate()}
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
  }
  if (contribution.can_accept) {
    items.push(
      <ActionItem
        key="accept"
        title={translate('Accept')}
        iconNode={<CheckIcon weight="bold" />}
        action={() => accept.mutate()}
        disabled={disabled}
        tooltip={tooltip}
      />,
      <ActionItem
        key="decline"
        title={translate('Decline')}
        iconNode={<XIcon weight="bold" />}
        action={() => decline.mutate()}
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
  }
  if (canDelegate) {
    items.push(
      <ActionItem
        key="delegate"
        title={translate('Hand on')}
        iconNode={<ShareFatIcon weight="bold" />}
        action={() =>
          openDialog(DelegateContributionDialog, {
            resolve: { proposal, contribution, title, refetch },
          })
        }
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
    if (contribution.delegate_uuid) {
      items.push(
        <ActionItem
          key="take-back"
          title={translate('Take back')}
          iconNode={<ArrowUUpLeftIcon weight="bold" />}
          action={() => takeBack.mutate()}
          disabled={disabled}
          tooltip={tooltip}
        />,
      );
    }
  }
  if (canExtend) {
    items.push(
      <ActionItem
        key="extend"
        title={translate('Extend deadline')}
        iconNode={<CalendarPlusIcon weight="bold" />}
        action={() =>
          openDialog(ExtendContributionDialog, {
            resolve: { proposal, contribution, title, refetch },
          })
        }
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
  }
  if (reopening) {
    items.push(
      <ActionItem
        key="reopen"
        title={translate('Request changes')}
        iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
        action={() =>
          openDialog(ReopenContributionDialog, {
            resolve: {
              proposal,
              step,
              contributionUuid: contribution.uuid,
              title,
              revision: reopening === 'revision',
              assessment: contribution,
              refetch,
            },
          })
        }
        disabled={disabled}
        tooltip={tooltip}
      />,
    );
  }
  if (!items.length) return null;
  return (
    <ActionsDropdown row={contribution} refetch={refetch}>
      {items}
    </ActionsDropdown>
  );
};

/** The row's name; an additional assessment is told apart on a line of its
 *  own, as the column is too narrow for one. */
const OfferingOrContributor: FC<{ contribution: StepContribution }> = ({
  contribution,
}) =>
  contribution.is_additional ? (
    <div className="flex flex-col">
      <span className="text-primary">{contribution.offering_name}</span>
      <span className="text-quaternary text-xs">
        {translate('Additional assessment')}
        {/* Submitted, its author is named in the submission's column. */}
        {contribution.status !== 'submitted' &&
          contribution.contributor_uuid &&
          contribution.contributor_full_name &&
          ` · ${contribution.contributor_full_name}`}
      </span>
    </div>
  ) : (
    <span className="text-primary">{contributionTitle(contribution)}</span>
  );

/**
 * The step's contributions as the proposal page lists its other records: a
 * flush table, one row per contribution, its details and actions in the
 * expanded row. A row the viewer has to fill opens by itself.
 */
const ContributionsTable: FC<{
  contributions: StepContribution[];
  step: ProposalWorkflowStepInstance;
  renderDetails(contribution: StepContribution): ReactNode;
  renderActions(contribution: StepContribution): ReactNode;
  /** Framed when it shares the section with the step's description. */
  bordered: boolean;
}> = ({ contributions, step, renderDetails, renderActions, bordered }) => {
  const rowsRef = useRef(contributions);
  rowsRef.current = contributions;
  const filter = useMemo(() => ({ rows: contributions }), [contributions]);
  const fetchData = useCallback(
    () =>
      Promise.resolve({
        rows: rowsRef.current,
        resultCount: rowsRef.current.length,
      }),
    [],
  );
  const tableProps = useTable({
    table: `StepContributions-${step.uuid}`,
    fetchData,
    filter,
  });
  // A row the viewer has to fill, accept or approve opens by itself, once.
  const opened = useRef(new Set<string>());
  useEffect(() => {
    for (const contribution of contributions) {
      const own =
        (contribution.can_fill && isContributionOpen(step, contribution)) ||
        contribution.can_accept ||
        contribution.can_approve;
      if (own && !opened.current.has(contribution.uuid)) {
        opened.current.add(contribution.uuid);
        if (!tableProps.toggled?.[contribution.uuid]) {
          tableProps.toggleRow(contribution.uuid);
        }
      }
    }
  }, [contributions, step, tableProps]);
  const columns: Column<StepContribution>[] = [
    {
      title: contributions.some((contribution) => contribution.is_per_offering)
        ? translate('Offering')
        : translate('Contributor'),
      render: ({ row }) => <OfferingOrContributor contribution={row} />,
    },
    {
      title: translate('Outcome'),
      render: ({ row }) =>
        verdictOf(row) ? (
          <span className="flex flex-wrap gap-1">
            <ContributionOutcomeBadge outcome={row.outcome} />
            <StandingBadge assessment={row} />
          </span>
        ) : (
          DASH_ESCAPE_CODE
        ),
    },
    {
      title: translate('Status'),
      render: ({ row }) => (
        <ContributionStatusBadge
          contribution={row}
          stepActive={isContributionWorkOpen(step, row)}
          awaitingApproval={awaitsApproval(row, step)}
        />
      ),
    },
    {
      title: translate('Submission'),
      render: ({ row }) => submissionLine(row) ?? DASH_ESCAPE_CODE,
      // An extended deadline names two dates and times: it wraps rather than
      // hide under the sticky actions column.
      ellipsis: false,
      className: 'whitespace-normal break-words py-2',
    },
  ].map((column, index) => ({
    ...column,
    // Widths that add up to the card; the other cells stay on one line.
    width: ['30%', '18%', '18%', '34%'][index],
  }));
  return (
    <Table<StepContribution>
      {...tableProps}
      // As the evaluator role tables: when framed, the header band opens the
      // frame and no second rule closes it.
      className={cn(
        PROPOSAL_FLUSH_TABLE_CLASS,
        bordered &&
          '[&>[data-slot=card-content]]:[--card-padding-y:0px] [&_[data-slot=table-responsive]]:border-b-0',
      )}
      columns={columns}
      verboseName={translate('contributions')}
      title={null}
      hasActionBar={false}
      hideRefresh
      hasPagination={false}
      cardBordered={bordered}
      minHeight="auto"
      placeholderHasRetry={false}
      expandableRow={({ row }) => renderDetails(row)}
      rowActions={({ row }) => renderActions(row)}
    />
  );
};

const StepContributions: FC<{
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contributions: StepContribution[];
  workflowStates?: ProposalWorkflowStepInstance[];
  refetch?(): void;
}> = ({ proposal, step, contributions, workflowStates, refetch }) => {
  const openState = useSectionOpenState();
  // Per row: its form open, an outsider's actions unlocked.
  const [uiByUuid, setUiByUuid] = useState<Record<string, ContributionUi>>({});
  const uiOf = (uuid: string) => uiByUuid[uuid] ?? {};
  const setUiOf = (uuid: string) => (ui: ContributionUi) =>
    setUiByUuid((current) => ({ ...current, [uuid]: ui }));
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  const { data: answers } = useStepContributionAnswers(
    proposal.uuid,
    step.call_step_uuid,
    hasForm,
  );
  // A per-offering step shows each card what its offering was asked for:
  // in the evaluation, the proposal's request; in an extension or final
  // report, what the run asks set against what was awarded.
  const runStep = Boolean(step.per_requested_offering && step.run_uuid);
  const { data: resourceRows } = useProposalResourceRows(
    step.per_requested_offering && !runStep ? proposal.uuid : '',
  );
  const { data: runs } = useProposalRuns(proposal.uuid, runStep);
  const { data: awards } = useAwardedResources(proposal.uuid, runStep);
  const run = runStep
    ? runs?.find((candidate) => candidate.uuid === step.run_uuid)
    : undefined;
  const anyFillable = contributions.some(
    (contribution) =>
      contribution.can_fill && isContributionOpen(step, contribution),
  );
  const requestedByOffering = useMemo(() => {
    const byOffering = new Map<string, RequestedResource[]>();
    for (const row of (resourceRows ?? []) as RequestedResource[]) {
      const key = row.requested_offering?.uuid;
      if (key) {
        byOffering.set(key, [...(byOffering.get(key) ?? []), row]);
      }
    }
    return byOffering;
  }, [resourceRows]);
  const awardedByOffering = useMemo(() => {
    const byOffering = new Map<string, AwardedResource[]>();
    for (const item of awards ?? []) {
      const key = item.requested_offering?.uuid;
      if (key) {
        byOffering.set(key, [...(byOffering.get(key) ?? []), item]);
      }
    }
    return byOffering;
  }, [awards]);
  // Nobody picks on an archived call.
  const archived = useArchivedCallReason(step);
  const toPickFor = archived ? [] : offeringsToPickFor(contributions);
  return (
    <AccordionCard
      id={`step-contributions-${step.call_step_uuid}`}
      title={translate('{step}: contributions', { step: step.step_name })}
      subtitle={
        step.per_requested_offering
          ? contributions.some((contribution) => contribution.is_additional)
            ? translate(
                'One contribution per requested offering, filled by its team, decides, unless one of its additional assessments is picked instead.',
              )
            : translate(
                'One contribution per requested offering, filled by its team.',
              )
          : step.contributors_lead_only
            ? translate('One contribution, written by the lead of the role.')
            : translate('One contribution per contributor.')
      }
      {...sectionOpenProps(
        openState,
        `step-contributions-${step.call_step_uuid}`,
        true,
      )}
    >
      {/* Whoever fills a contribution reads the step's description in it. */}
      {step.step_description && !anyFillable && (
        <p
          className="mb-3 text-secondary whitespace-pre-line"
          data-testid="step-description"
        >
          {step.step_description}
        </p>
      )}
      {toPickFor.length > 0 && (
        <AlertItem
          variant="warning"
          type="floating"
          className="mb-3"
          title={translate('Pick the assessment that stands')}
          body={translate(
            'Several assessments of {offerings} are submitted. Pick one of each offering from its row’s menu: the step cannot complete before.',
            { offerings: toPickFor.join(', ') },
          )}
          data-testid="assessments-to-pick"
        />
      )}
      <ContributionsTable
        contributions={contributions}
        step={step}
        bordered={Boolean(step.step_description && !anyFillable)}
        renderDetails={(contribution) => (
          <ContributionDetails
            proposal={proposal}
            step={step}
            contribution={contribution}
            answers={answers?.[contribution.uuid]}
            workflowStates={workflowStates}
            requested={
              contribution.requested_offering_uuid
                ? requestedByOffering.get(contribution.requested_offering_uuid)
                : undefined
            }
            run={run}
            awarded={
              run && awards && contribution.requested_offering_uuid
                ? (awardedByOffering.get(
                    contribution.requested_offering_uuid,
                  ) ?? [])
                : undefined
            }
            refetch={refetch}
            ui={uiOf(contribution.uuid)}
            setUi={setUiOf(contribution.uuid)}
          />
        )}
        renderActions={(contribution) => (
          <ContributionRowActions
            proposal={proposal}
            step={step}
            contribution={contribution}
            workflowStates={workflowStates}
            refetch={refetch}
            ui={uiOf(contribution.uuid)}
            setUi={setUiOf(contribution.uuid)}
          />
        )}
      />
    </AccordionCard>
  );
};

/**
 * The steps with contribution cards on the proposal, in workflow order, each
 * with the contributions shown on it. A step listed nowhere here has no card.
 */
export const groupContributionsByStep = (
  contributions: StepContribution[] | undefined,
  workflowStates: ProposalWorkflowStepInstance[] | undefined,
  hiddenStepUuids?: string[],
) => {
  const activeSteps = new Set(
    (workflowStates ?? [])
      .filter((step) => step.status === 'active')
      .map((step) => step.call_step_uuid),
  );
  const byStep = new Map<string, StepContribution[]>();
  for (const contribution of (contributions ?? []).filter(
    (contribution) =>
      // A reviewer's contribution is their review, shown as such; a slot
      // taken out of the work before anything was submitted is no work --
      // except one paused on a running step, which may yet resume.
      !contribution.review_uuid &&
      !(
        ['withdrawn', 'expired', 'declined'].includes(contribution.status) &&
        !contribution.submitted_at &&
        !(
          contribution.status === 'expired' &&
          activeSteps.has(contribution.call_step_uuid)
        )
      ),
  )) {
    const list = byStep.get(contribution.call_step_uuid) ?? [];
    list.push(contribution);
    byStep.set(contribution.call_step_uuid, list);
  }
  return (workflowStates ?? [])
    .filter(
      (step) =>
        byStep.has(step.call_step_uuid) &&
        !hiddenStepUuids?.includes(step.call_step_uuid) &&
        // A response step's form is shown with what it responds to.
        !isResponseStep(step),
    )
    .map((step) => ({
      step,
      contributions: byStep.get(step.call_step_uuid),
    }));
};

interface StepContributionsSectionProps {
  proposal: Proposal;
  workflowStates: ProposalWorkflowStepInstance[] | undefined;
  /** Steps shown elsewhere on the page, as what a later step reads. */
  hiddenStepUuids?: string[];
  refetch?(): void;
}

/**
 * The work done inside the proposal's steps, one card per contribution -- per
 * requested offering or per person -- with its form, outcome and conditions.
 * A contributor fills and submits their own card here; everyone else sees
 * what the backend lets them read.
 */
export const StepContributionsSection: FC<StepContributionsSectionProps> = ({
  proposal,
  workflowStates,
  hiddenStepUuids,
  refetch,
}) => {
  const { data: contributions } = useProposalContributions(proposal.uuid);

  const groups = useMemo(
    () =>
      groupContributionsByStep(contributions, workflowStates, hiddenStepUuids),
    [contributions, workflowStates, hiddenStepUuids],
  );

  if (!groups.length) {
    return null;
  }
  return (
    <>
      {groups.map(({ step, contributions: stepContributions }) => (
        <StepContributions
          key={step.call_step_uuid}
          proposal={proposal}
          step={step}
          contributions={stepContributions}
          workflowStates={workflowStates}
          refetch={refetch}
        />
      ))}
    </>
  );
};
