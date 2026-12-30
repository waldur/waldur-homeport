import { FC, ReactNode, useEffect, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, proposalProposalsResourcesList } from 'waldur-js-client';
import { createFetcher, Fetcher, Table, useTable } from 'waldur-table';

import { PROPOSAL_FLUSH_TABLE_CLASS } from '../flushTable';

import { RequestChangeProps } from './applicantChange';
import { useRequestPresentation } from './requestPresentation';
import { resourceRequestColumns } from './resourceRequestColumns';
import { requestExpandableRowFor } from './ResourceRequestExpandableRow';
import { ResourceRequestItemActions } from './ResourceRequestItemActions';
import { ProposalResource } from './types';

interface ResourceRequestsTableProps extends RequestChangeProps {
  proposal: Proposal;
  readOnly?: boolean;
  onFetch(rows: ProposalResource[]): void;
  /** Hands over the table's reload, for what changes requests outside it. */
  onTableReady?(fetch: () => void): void;
  /** Reloads the table and whatever else shows the requests. */
  refetch(): void;
  /** About every request, below the table: a reviewer's comments, say. */
  children?: ReactNode;
}

/** The resources a proposal asks for, with a menu to change each. */
export const ResourceRequestsTable: FC<ResourceRequestsTableProps> = ({
  proposal,
  readOnly,
  onFetch,
  onTableReady,
  refetch,
  children,
  ...changeProps
}) => {
  const { pricesConcealed } = useRequestPresentation();
  const tableProps = useTable({
    table: 'ProposalResourcesList',
    fetchData: createFetcher(proposalProposalsResourcesList, {
      path: { uuid: proposal.uuid },
      // The rows as the columns read them: the API's type leaves more open.
    }) as unknown as Fetcher<ProposalResource>,
    onFetch,
  });

  const ExpandableRow = useMemo(
    () => requestExpandableRowFor(proposal.uuid),
    [proposal.uuid],
  );
  const columns = useMemo(
    () =>
      resourceRequestColumns({
        // A read-only view cannot fix a missing option, so it is not pointed
        // out there.
        showMissingOptions: !readOnly,
        proposalUuid: readOnly ? undefined : proposal.uuid,
        pricesConcealed,
      }),
    [proposal.uuid, readOnly, pricesConcealed],
  );

  // The Add button sits on the card's title row, outside this component, so it
  // is handed the reload the table would otherwise keep to itself.
  useEffect(() => {
    onTableReady?.(tableProps.fetch);
  }, [onTableReady, tableProps.fetch]);

  return (
    <div className={PROPOSAL_FLUSH_TABLE_CLASS}>
      <Table<ProposalResource>
        {...tableProps}
        // Provider and category live in the expanded row instead: the progress
        // rail narrows this panel, and six columns pushed estimated cost and
        // purchase order — what a reviewer is here for — behind a sideways
        // scroll.
        columns={columns}
        // The step card above already carries this heading and its own border;
        // repeating both gave the panel a second "Resource requests" title inside
        // a nested box. Same treatment the project team step gives its table.
        hideTitle
        // Nothing to put in it: Add is on the card's title row.
        hasActionBar={false}
        cardBordered={false}
        // The step is already a card: this table adds no card and no insets of
        // its own, so it sits flush inside the step rather than reading as a
        // second panel nested in the first.
        className="border-0 shadow-none rounded-none"
        bodyClassName="p-0"
        headerClassName="mx-0"
        fullWidth
        verboseName={translate('Resources')}
        emptyMessage={
          readOnly
            ? translate('No resources available in the current project.')
            : translate(
                'No resources available in the current project. Start by adding or managing resources to get started.',
              )
        }
        minHeight="auto"
        expandableRow={ExpandableRow}
        // Read-only, no Actions column. The step's own reload, not the
        // table's: an edit or a delete changes what the summary totals just
        // as much as an add does, and only the former reloads both.
        rowActions={
          readOnly
            ? undefined
            : ({ row }) => (
                <ResourceRequestItemActions
                  row={row}
                  proposal={proposal}
                  refetch={refetch}
                  {...changeProps}
                />
              )
        }
      />
      {children}
    </div>
  );
};
