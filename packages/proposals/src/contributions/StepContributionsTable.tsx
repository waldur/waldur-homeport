import {
  createContext,
  FC,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  formatDate,
  formatDateTime,
  formatRelative,
  translate,
} from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';
import { Column, DASH_ESCAPE_CODE, Table, useTable } from 'waldur-table';
import { AlertItem, cn } from 'waldur-ui';

import { PROPOSAL_FLUSH_TABLE_CLASS } from '../flushTable';

import { awaitsApproval } from './approvals';
import { offeringsToPickFor, verdictOf } from './assessments';
import { ContributionOutcomeBadge } from './ContributionOutcomeBadge';
import { ContributionStatusBadge } from './ContributionStatusBadge';
import {
  contributionTitle,
  isContributionOpen,
  isContributionWorkOpen,
} from './contributionText';
import { StandingBadge } from './StandingBadge';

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

const RenderDetailsContext = createContext<
  (contribution: StepContribution) => ReactNode
>(() => null);

/**
 * An open row's details. The table mounts this as a component, so it is one
 * and the same on every render: a function made anew would draw the row, and
 * the form being filled in there, from scratch each time.
 */
const ContributionDetailsRow: FC<{ row: StepContribution }> = ({ row }) => (
  <>{useContext(RenderDetailsContext)(row)}</>
);

/**
 * A step's contributions, as the body of its card: the step's description,
 * whose assessments are still to be picked from, and a flush table, one row
 * per contribution, its details in the expanded row. A row the viewer has to
 * fill opens by itself.
 */
export const StepContributionsTable: FC<{
  contributions: StepContribution[];
  step: ProposalWorkflowStepInstance;
  /** Whether assessments can be picked at all: not on an archived call. */
  canPick?: boolean;
  renderDetails(contribution: StepContribution): ReactNode;
  renderActions(contribution: StepContribution): ReactNode;
}> = ({
  contributions,
  step,
  canPick = true,
  renderDetails,
  renderActions,
}) => {
  // Whoever fills a contribution reads the step's description in it.
  const description = contributions.some(
    (contribution) =>
      contribution.can_fill && isContributionOpen(step, contribution),
  )
    ? null
    : step.step_description;
  // Framed when it shares the card with the description.
  const bordered = Boolean(description);
  const toPickFor = canPick ? offeringsToPickFor(contributions) : [];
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
    <RenderDetailsContext.Provider value={renderDetails}>
      {description && (
        <p
          className="mb-3 text-secondary whitespace-pre-line"
          data-testid="step-description"
        >
          {description}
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
        expandableRow={ContributionDetailsRow}
        rowActions={({ row }) => renderActions(row)}
      />
    </RenderDetailsContext.Provider>
  );
};
