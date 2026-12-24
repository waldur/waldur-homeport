import {
  ArrowUUpLeftIcon,
  CheckIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  SealCheckIcon,
  ShareFatIcon,
  XIcon,
} from '@phosphor-icons/react';
import { UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';
import { formatUsageValue, translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  ProviderRequestedResource,
  StepContribution,
} from 'waldur-js-client';
import {
  actingForTexts,
  actsAsOutsider,
  ContributionOutcomeBadge,
  contributionStatusHint,
  contributionStatusLabel,
  contributionTitle,
  delegationLine,
  ContributionViewer,
  DelegateContributionDialog,
  getRequestedLines,
  isContributionOpen,
  isContributionWorkOpen,
  offeringsToPickFor,
  ProposalRef,
  ReopenedNotice,
  StandingBadge,
  SubmitContributionDialog,
  useAssessmentActions,
  useContributionActions,
  verdictOf,
} from 'waldur-proposals';
import {
  ActionsDropdown,
  CellHint as Hint,
  Column,
  QueryTable,
  useStableColumns,
  withRows,
} from 'waldur-table';
import {
  AlertItem,
  Badge,
  formatDateValue,
  MenuActionItem,
  ModalService,
  PropertyList,
  TextLink,
  useModal,
} from 'waldur-ui';

import { DASH } from './format';

const STATUS_VARIANTS: Record<string, 'neutral' | 'info' | 'success'> = {
  pending: 'neutral',
  accepted: 'info',
  submitted: 'success',
};

/** One line per requested component: "CPU Core Hours: 180,000 hours". */
const requestedLines = (rows: ProviderRequestedResource[] | undefined) =>
  (rows ?? [])
    .flatMap((row) =>
      getRequestedLines(
        row.limits as Record<string, number> | undefined,
        row.requested_offering?.components,
      ),
    )
    .map((line) =>
      [`${line.label}:`, formatUsageValue(line.amount), line.unit]
        .filter(Boolean)
        .join(' '),
    );

/**
 * The recommended amounts as lines, labelled from the components of every
 * request on the offering: a recommendation is for the offering as a whole,
 * and a component may be asked for on only one of its requests.
 */
export const recommendedLines = (
  rows: ProviderRequestedResource[] | undefined,
  recommended: Record<string, number> | null | undefined,
) => {
  if (!rows?.length || !recommended) {
    return [];
  }
  const components = [
    ...new Map(
      rows
        .flatMap((row) => row.requested_offering?.components ?? [])
        .map((component) => [component.type, component]),
    ).values(),
  ];
  return getRequestedLines(recommended, components).map((line) =>
    [`${line.label}:`, formatUsageValue(line.amount), line.unit]
      .filter(Boolean)
      .join(' '),
  );
};

/** Still open to be filled in: its own team's, or handed to the viewer. */
const isFillable = (
  row: StepContribution,
  step: ProposalWorkflowStepInstance,
) => row.can_fill && isContributionOpen(step, row);

interface RowContext {
  proposal: ProposalRef;
  step: ProposalWorkflowStepInstance;
  viewer?: ContributionViewer | null;
  /** Where the step's form is filled in, on the portal's proposal page. */
  formHref?: string;
  refetch(): void;
}

/**
 * Everything the contribution's card showed, in its nested row: what was
 * requested in full, when it is due or was submitted, who holds it, what
 * the step asks and the outcomes it takes, its conditions and comment, the
 * form's unanswered questions, and, off the team, that it is theirs.
 */
const ContributionDetails = ({
  row,
  step,
  requested,
  formHref,
  fillable,
  outsider,
}: {
  row: StepContribution;
  step: ProposalWorkflowStepInstance;
  requested?: ProviderRequestedResource[];
  formHref?: string;
  fillable: boolean;
  outsider: boolean;
}) => {
  const unanswered = row.unanswered_required_count ?? 0;
  const lines = requestedLines(requested);
  const recommended = recommendedLines(requested, row.recommended_limits);
  const outcomes = step.contribution_outcomes ?? [];
  return (
    <div className="flex flex-col gap-3">
      <ReopenedNotice own reopening={row.reopening} />
      <PropertyList variant="summary">
        <PropertyList.Item
          label={translate('Requested')}
          value={
            lines.length ? (
              <ul className="mb-0">
                {lines.map((line, index) => (
                  <li key={`${index}-${line}`}>{line}</li>
                ))}
              </ul>
            ) : null
          }
        />
        <PropertyList.Item
          label={translate('Recommended')}
          value={
            recommended.length ? (
              <ul className="mb-0">
                {recommended.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null
          }
        />
        <PropertyList.Item
          label={translate('Due')}
          value={formatDateValue(row.due_at)}
        />
        <PropertyList.Item
          label={translate('Submitted')}
          value={formatDateValue(row.submitted_at)}
        />
        <PropertyList.Item
          label={translate('Handed on')}
          value={delegationLine(row)}
        />
        <PropertyList.Item
          label={translate('What is asked of you')}
          value={
            step.step_description ||
            (row.is_per_offering && row.offering_name
              ? translate(
                  'Assess whether this proposal can be served by {offering}.',
                  { offering: row.offering_name },
                )
              : translate('Give your assessment of this proposal.'))
          }
        />
        {fillable && outcomes.length ? (
          <PropertyList.Item
            label={translate('Submit one of')}
            value={
              <span className="flex flex-wrap gap-1.5">
                {outcomes.map((outcome) => (
                  <ContributionOutcomeBadge key={outcome} outcome={outcome} />
                ))}
              </span>
            }
          />
        ) : null}
        <PropertyList.Item
          label={translate('Conditions')}
          value={row.conditions || null}
        />
        <PropertyList.Item
          label={translate('Comment')}
          value={row.comment || null}
        />
      </PropertyList>
      {fillable && unanswered > 0 ? (
        <AlertItem
          variant="warning"
          type="floating"
          title={translate(
            '{count} required questions of the form are unanswered',
            { count: unanswered },
          )}
          body={
            formHref ? (
              <TextLink to={formHref}>{translate('Fill in the form')}</TextLink>
            ) : undefined
          }
        />
      ) : null}
      {outsider ? (
        <AlertItem
          variant="info"
          type="floating"
          title={actingForTexts(row).readOnly}
          body={translate(
            'You may act on it for them from its menu, but it is their work: you are asked first.',
          )}
        />
      ) : null}
    </div>
  );
};

/**
 * A contribution's actions in the row's 3-dots menu, as every table in the
 * portal has them. Off the slot's offering team (a call manager, staff, an
 * owner) each is confirmed first: it is done for that team, as the portal's
 * card asks before unlocking it (ContributionActLock).
 */
const ContributionActions = ({
  row,
  context,
}: {
  row: StepContribution;
  context: RowContext;
}) => {
  const { proposal, step, viewer, refetch } = context;
  const { confirm } = useModal();
  const { accept, decline, takeBack } = useContributionActions(
    proposal,
    row,
    refetch,
  );
  const { add, pick, takeBackOwn } = useAssessmentActions(
    proposal,
    row,
    refetch,
  );
  const title = contributionTitle(row);
  const outsider = actsAsOutsider(viewer, row);
  const fillable = isFillable(row, step);
  const asTeam = async (action: () => void) => {
    if (outsider) {
      try {
        const texts = actingForTexts(row);
        await confirm(texts.question, texts.whose, {
          positiveButton: translate('Act for them'),
        });
      } catch {
        return;
      }
    }
    action();
  };
  const canTakeBackOwn =
    fillable && row.is_additional && viewer?.uuid === row.contributor_uuid;
  if (
    !fillable &&
    !row.can_delegate &&
    !row.can_accept &&
    !row.can_pick &&
    !row.can_add_assessment
  ) {
    return null;
  }
  return (
    <ActionsDropdown row={row}>
      {row.can_pick ? (
        <MenuActionItem
          label={translate('Pick this assessment')}
          iconNode={<SealCheckIcon weight="bold" />}
          action={() => pick.mutate()}
        />
      ) : null}
      {row.can_add_assessment ? (
        <MenuActionItem
          label={translate('Add your own assessment')}
          iconNode={<PlusIcon weight="bold" />}
          action={() => add.mutate()}
        />
      ) : null}
      {canTakeBackOwn ? (
        <MenuActionItem
          label={translate('Take back your assessment')}
          iconNode={<XIcon weight="bold" />}
          action={() => takeBackOwn.mutate()}
        />
      ) : null}
      {fillable ? (
        <MenuActionItem
          label={translate('Submit contribution')}
          iconNode={<PaperPlaneTiltIcon weight="bold" />}
          action={() =>
            asTeam(() =>
              ModalService.open(SubmitContributionDialog, {
                resolve: { proposal, step, contribution: row, title, refetch },
              }),
            )
          }
        />
      ) : null}
      {row.can_delegate ? (
        <MenuActionItem
          label={translate('Hand on')}
          iconNode={<ShareFatIcon weight="bold" />}
          action={() =>
            asTeam(() =>
              ModalService.open(DelegateContributionDialog, {
                resolve: {
                  proposal,
                  contribution: row,
                  title,
                  currentUserUuid: viewer?.uuid,
                  refetch,
                },
              }),
            )
          }
        />
      ) : null}
      {row.can_delegate && row.delegate_uuid ? (
        <MenuActionItem
          label={translate('Take back')}
          iconNode={<ArrowUUpLeftIcon weight="bold" />}
          action={() => asTeam(() => takeBack.mutate())}
        />
      ) : null}
      {row.can_accept ? (
        <>
          <MenuActionItem
            label={translate('Accept')}
            iconNode={<CheckIcon weight="bold" />}
            action={() => accept.mutate()}
          />
          <MenuActionItem
            label={translate('Decline')}
            iconNode={<XIcon weight="bold" />}
            iconColor="danger"
            className="text-danger"
            action={() => decline.mutate()}
          />
        </>
      ) : null}
    </ActionsDropdown>
  );
};

/**
 * A step's contributions as the portal lists records: one row per offering
 * (or person) with its status and what was requested, the rest in its
 * nested row and its actions in the row's menu.
 */
export const ContributionsTable = ({
  query,
  rows,
  requestsByOffering,
  ...context
}: RowContext & {
  query: Pick<
    UseQueryResult<unknown>,
    'isLoading' | 'isError' | 'error' | 'refetch' | 'dataUpdatedAt'
  >;
  rows: StepContribution[];
  requestsByOffering: Map<string, ProviderRequestedResource[]>;
}) => {
  // Per person, the row is its holder and requests nothing of an offering.
  const perOffering = Boolean(context.step.per_requested_offering);
  const columns: Column<StepContribution>[] = [
    {
      id: 'title',
      // One row per requested offering, or per contributor (an expert).
      title: perOffering ? translate('Offering') : translate('Contributor'),
      // Several additional assessments of one offering differ by author.
      render: ({ row }) => (
        <>
          {contributionTitle(row)}
          {row.is_additional && row.contributor_full_name ? (
            <div className="text-quaternary">{row.contributor_full_name}</div>
          ) : null}
        </>
      ),
    },
    {
      id: 'status',
      title: translate('Status'),
      // Its status until submitted, then the outcome it was submitted with;
      // what the status means behind its info icon.
      render: ({ row }) =>
        verdictOf(row) ? (
          <span className="flex flex-wrap gap-1">
            <ContributionOutcomeBadge outcome={row.outcome} />
            <StandingBadge assessment={row} />
          </span>
        ) : (
          <Hint
            hint={contributionStatusHint(
              row.status,
              isContributionWorkOpen(context.step, row),
            )}
          >
            <Badge
              variant={STATUS_VARIANTS[row.status] ?? 'neutral'}
              shape="pill"
              tone="outline"
            >
              {contributionStatusLabel(
                row.status,
                isContributionWorkOpen(context.step, row),
              )}
            </Badge>
          </Hint>
        ),
    },
    // Last: in a narrow column its tail is what the table cuts, not the status.
    ...(perOffering
      ? [
          {
            id: 'requested',
            title: translate('Requested'),
            render: ({ row }) =>
              (row.requested_offering_uuid &&
                requestedLines(
                  requestsByOffering.get(row.requested_offering_uuid),
                ).join(', ')) ||
              DASH,
          },
        ]
      : []),
  ];
  const expandableRow = useMemo(
    () =>
      ({ row }: { row: StepContribution }) => (
        <ContributionDetails
          row={row}
          step={context.step}
          requested={
            row.requested_offering_uuid
              ? requestsByOffering.get(row.requested_offering_uuid)
              : undefined
          }
          formHref={context.formHref}
          fillable={isFillable(row, context.step)}
          outsider={
            actsAsOutsider(context.viewer, row) &&
            (isFillable(row, context.step) || row.can_delegate)
          }
        />
      ),

    [context.formHref, context.step, context.viewer, requestsByOffering],
  );
  const rowActions = useMemo(
    () =>
      ({ row }: { row: StepContribution }) => (
        <ContributionActions row={row} context={context} />
      ),

    [context.proposal, context.step, context.viewer],
  );
  const toPickFor = offeringsToPickFor(rows);
  const table = (
    <QueryTable
      table={`provider-calls-contributions-${context.step.uuid}`}
      query={withRows(query, rows)}
      columns={useStableColumns(columns)}
      rowActions={rowActions}
      // Every row opens to all its contribution's details, lined up with the
      // row's first text: the step's card pads this full-width table, so its
      // rows keep the normal 52px indent past the expander.
      expandableRow={expandableRow}
      expandableRowClassName="[&>[data-slot=expanded-row-content]]:ps-13"
      hasPagination={false}
      minHeight="auto"
      // Alone in the step's card: no second outline inside it.
      cardBordered={false}
      fullWidth
      // The step's card pads it already: no second padding under the rows.
      bodyClassName="pb-0"
      emptyMessage={translate('No contribution is asked of your team here.')}
    />
  );
  return toPickFor.length ? (
    <>
      <AlertItem
        variant="warning"
        type="floating"
        className="mb-3"
        title={translate('Pick the assessment that stands')}
        body={translate(
          'Several assessments of {offerings} are submitted. Pick one of each offering from its row’s menu: the step cannot complete before.',
          { offerings: toPickFor.join(', ') },
        )}
      />
      {table}
    </>
  ) : (
    table
  );
};
