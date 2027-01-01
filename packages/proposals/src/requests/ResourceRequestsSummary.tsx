import { ReactNode, useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, proposalProposalsResourcesList } from 'waldur-js-client';
import { Column, Table, useTable } from 'waldur-table';
import { AccordionCard } from 'waldur-ui';

import {
  sectionOpenProps,
  useSectionOpenState,
} from '../applicationForm/sectionOpen';
import { AwardComparisonRow } from '../awards/awardComparison';
import { PROPOSAL_FLUSH_TABLE_CLASS } from '../flushTable';

import { useRequestPresentation } from './requestPresentation';
import { resourceRequestColumns } from './resourceRequestColumns';
import { requestExpandableRowFor } from './ResourceRequestExpandableRow';
import { ProposalResource } from './types';

// Offering, recurring, subscription, period, purchase order. Without widths
// every column keeps a 150px floor (200px for the first), which pushed this
// table past the card beside the progress rail; here the cells wrap instead,
// inside widths that add up to the card. The applicant's own table sits in a
// full-width form and keeps the defaults.
const SUMMARY_COLUMN_WIDTHS = ['28%', '18%', '18%', '14%', '22%'];

const fitSummaryColumns = (
  summaryColumns: Column<ProposalResource>[],
): Column<ProposalResource>[] =>
  summaryColumns.map((column, index) => ({
    ...column,
    width: SUMMARY_COLUMN_WIDTHS[index] ?? column.width,
    ellipsis: false,
  }));

interface ResourceRequestsSummaryProps {
  proposal: Proposal;
  /** The award set against the request; absent when the viewer cannot read it. */
  awardRows?: AwardComparisonRow[];
  /** In place of the shared offering column: one that shows the award, say. */
  offeringColumn?: Column<ProposalResource>;
  /** Above the table. */
  note?: ReactNode;
  /** About every request, below the table. */
  comments?: ReactNode;
}

/**
 * The resources a proposal asks for, read-only, as one card. The same columns
 * the applicant filled the table under, so a reviewer or manager weighs the
 * same figures. Provider and category stay in the expanded row.
 */
export const ResourceRequestsSummary = ({
  proposal,
  awardRows,
  offeringColumn,
  note,
  comments,
}: ResourceRequestsSummaryProps) => {
  const { callVocabulary, pricesConcealed } = useRequestPresentation();
  const openState = useSectionOpenState();
  const tableColumns = useMemo(() => {
    const columns = resourceRequestColumns({ pricesConcealed });
    return fitSummaryColumns(
      offeringColumn ? [offeringColumn, ...columns.slice(1)] : columns,
    );
  }, [offeringColumn, pricesConcealed]);
  // The answers to the offering's questions are read with the proposal.
  const ExpandableRow = useMemo(
    () => requestExpandableRowFor(proposal.uuid, awardRows),
    [proposal.uuid, awardRows],
  );
  const tableProps = useTable({
    // Its own key: the applicant's editable table keeps separate state.
    table: 'ProposalResourcesSummary',
    fetchData: createFetcher(proposalProposalsResourcesList, {
      path: { uuid: proposal.uuid },
    }),
  });

  // What the card holds, without opening it. Named while there are few
  // enough to read at a glance — the offering is the thing actually chosen —
  // and counted once a list would crowd the header.
  const rows = tableProps.rows ?? [];
  const count = tableProps.pagination?.resultCount ?? rows.length;
  const chosen =
    count === 0
      ? undefined
      : count <= 2 && rows.length === count
        ? rows
            .map((row) => row.requested_offering.offering_name)
            .filter(Boolean)
            .join(', ')
        : count === 1
          ? translate('{count} offering', { count })
          : translate('{count} offerings', { count });

  return (
    <AccordionCard
      id="step-resource-requests"
      title={translate('Resource requests')}
      // What was asked for, in the subtitle: the header's right side is for
      // actions, and the section folded still says it.
      subtitle={
        chosen
          ? callVocabulary
            ? translate('Resources requested for this proposal: {chosen}.', {
                chosen,
              })
            : translate(
                'Resources requested for this access request: {chosen}.',
                { chosen },
              )
          : callVocabulary
            ? translate('Resources requested for this proposal.')
            : translate('Resources requested for this access request.')
      }
      {...sectionOpenProps(openState, 'step-resource-requests', false)}
    >
      {note}
      <Table<ProposalResource>
        {...tableProps}
        className={PROPOSAL_FLUSH_TABLE_CLASS}
        // A frame only to set it apart from the comments below it.
        cardBordered={Boolean(comments)}
        title={null}
        hasActionBar={false}
        columns={tableColumns}
        hideRefresh
        expandableRow={ExpandableRow}
        minHeight="auto"
      />
      {comments}
    </AccordionCard>
  );
};
