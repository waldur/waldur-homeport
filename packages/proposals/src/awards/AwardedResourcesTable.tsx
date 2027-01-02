import { useQueryClient } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { OfferingAssessment } from 'waldur-js-client';
import {
  Column,
  ExpandableContainer,
  renderFieldOrDash,
  Table,
  useTable,
} from 'waldur-table';
import { LoadingErred, LoadingSpinner, PropertyList } from 'waldur-ui';

import { OfferingAssessmentNote } from '../contributions/OfferingAssessmentNote';
import { useOfferingAssessments } from '../contributions/queries';
import { PROPOSAL_FLUSH_TABLE_CLASS } from '../flushTable';
import { getRequestedResourceCost } from '../requests/requestedResourceCost';
import { RequestedResourceCostLabel } from '../requests/RequestedResourceCostLabel';
import { useRequestPresentation } from '../requests/requestPresentation';

import { AwardComparisonRow } from './awardComparison';
import {
  AwardAmountsComparison,
  AwardDetails,
  AwardOfferingCell,
} from './AwardComparisonCells';
import { asCostRow, awardedResourcesKey } from './awardedResources';
import { AwardComparison } from './useAwardComparison';

/** The assessments of the offering the item was requested on, by step. */
const assessmentsFor = (
  row: AwardComparisonRow,
  assessments: Record<string, OfferingAssessment[]>,
) =>
  assessments[(row.requested ?? row.awarded)?.requested_offering?.uuid ?? ''] ??
  [];

// One line a row; the plan, options, amounts and who changed an item are in
// its expanded row, as other tables keep their details.
const getColumns = (pricesConcealed: boolean): Column<AwardComparisonRow>[] => [
  {
    title: translate('Offering'),
    render: ({ row }) => <AwardOfferingCell row={row} />,
    width: '40%',
  },
  ...(pricesConcealed
    ? []
    : [
        {
          title: translate('Estimated cost'),
          render: ({ row }) =>
            row.awarded ? (
              <RequestedResourceCostLabel
                cost={getRequestedResourceCost(asCostRow(row.awarded))}
              />
            ) : (
              <>{renderFieldOrDash(null)}</>
            ),
          width: '20%',
        },
      ]),
  {
    title: translate('Description'),
    render: ({ row }) => <>{renderFieldOrDash(row.awarded?.description)}</>,
    // The widths add up to the card beside the progress rail.
    width: pricesConcealed ? '60%' : '40%',
  },
];

interface AwardedResourcesTableProps {
  proposalUuid: string;
  /** What useAwardComparison read. */
  comparison: AwardComparison;
  /** The award can be changed: a line then says what it still lacks. */
  editable?: boolean;
  /** Keep its identity between renders, or every row's menu is remounted. */
  rowActions?: FC<{ row: AwardComparisonRow }>;
}

/** What the award grants, a line per item, set against what was requested. */
export const AwardedResourcesTable = ({
  proposalUuid,
  comparison: { awards, requests, rows },
  editable = false,
  rowActions,
}: AwardedResourcesTableProps) => {
  const queryClient = useQueryClient();
  const { pricesConcealed } = useRequestPresentation();
  // The per-offering technical assessment, beside what is awarded on each
  // offering: its outcome, and the conditions the award is given under.
  const { data: assessmentList } = useOfferingAssessments(proposalUuid);
  const columns = useMemo(() => getColumns(pricesConcealed), [pricesConcealed]);
  const assessments = useMemo(
    () =>
      (assessmentList ?? []).reduce<Record<string, OfferingAssessment[]>>(
        (byOffering, assessment) => {
          (byOffering[assessment.requested_offering_uuid] ??= []).push(
            assessment,
          );
          return byOffering;
        },
        {},
      ),
    [assessmentList],
  );
  // showMissingOptions: the call manager editing the award is told what a
  // line still lacks; an applicant or reviewer reading it cannot act on that.
  const expandableRow = useMemo(
    () =>
      ({ row }: { row: AwardComparisonRow }) => (
        <ExpandableContainer className="flex flex-col gap-6">
          <PropertyList variant="summary" termWidth="175px">
            <AwardDetails row={row} showMissingOptions={editable}>
              {assessmentsFor(row, assessments).map((assessment) => (
                <OfferingAssessmentNote
                  key={assessment.contribution_uuid}
                  assessment={assessment}
                />
              ))}
            </AwardDetails>
          </PropertyList>
          <AwardAmountsComparison row={row} requests={requests.data} />
        </ExpandableContainer>
      ),
    [assessments, editable, requests.data],
  );

  // The rows live in the queries above; the version puts a change to either
  // into the table's query key, so an edit refreshes the table.
  const version = `${awards.dataUpdatedAt}-${requests.dataUpdatedAt}`;
  const filter = useMemo(() => ({ version }), [version]);
  const tableProps = useTable({
    table: `ProposalAwardedResources-${proposalUuid}`,
    fetchData: () =>
      Promise.resolve({ rows: rows ?? [], resultCount: rows?.length ?? 0 }),
    filter,
  });

  if (requests.isLoading) {
    return <LoadingSpinner />;
  }
  if (awards.error) {
    return (
      <LoadingErred
        loadData={() =>
          queryClient.invalidateQueries({
            queryKey: awardedResourcesKey(proposalUuid),
          })
        }
      />
    );
  }
  return (
    <Table<AwardComparisonRow>
      // The table redraws a row only when its data changes, never for a
      // new rowActions alone, so completing the decision would leave the
      // menu on every row. Mount a fresh table when editing opens or
      // closes.
      key={editable ? 'editable' : 'read-only'}
      {...tableProps}
      // A short list, shown whole.
      hasPagination={false}
      className={PROPOSAL_FLUSH_TABLE_CLASS}
      cardBordered={false}
      title={null}
      hasActionBar={false}
      hideRefresh
      placeholderHasRetry={false}
      minHeight="auto"
      verboseName={translate('awarded resources')}
      emptyMessage={translate('Nothing is awarded yet.')}
      columns={columns}
      expandableRow={expandableRow}
      rowActions={rowActions}
    />
  );
};
