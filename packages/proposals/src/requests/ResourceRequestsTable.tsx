import { FC, ReactNode, useEffect, useMemo } from 'react';
import { Form, useFormState } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, proposalProposalsResourcesList } from 'waldur-js-client';
import { createFetcher, Fetcher, Table, useTable } from 'waldur-table';

import { PROPOSAL_FLUSH_TABLE_CLASS } from '../flushTable';

import { RequestChangeProps } from './applicantChange';
import { CallOfferingFilter } from './CallOfferingFilter';
import { useRequestPresentation } from './requestPresentation';
import { resourceRequestColumns } from './resourceRequestColumns';
import { requestExpandableRowFor } from './ResourceRequestExpandableRow';
import { ResourceRequestItemActions } from './ResourceRequestItemActions';
import { ProposalResource } from './types';

const FILTER_FORM_ID = 'ProposalResourcesFilter';

// Stable identity so the inert filter form does not reinitialise on every render.
const NOOP_SUBMIT = () => undefined;

interface ResourceRequestsTableProps extends RequestChangeProps {
  proposal: Proposal;
  /** The call's offerings the filter can choose between. */
  offerings?: Parameters<typeof CallOfferingFilter>[0]['options'];
  readOnly?: boolean;
  onFetch(rows: ProposalResource[]): void;
  /** Hands over the table's reload, for what changes requests outside it. */
  onTableReady?(fetch: () => void): void;
  /** Reloads the table and whatever else shows the requests. */
  refetch(): void;
  /** About every request, below the table: a reviewer's comments, say. */
  children?: ReactNode;
}

const RequestsTable: FC<ResourceRequestsTableProps> = ({
  proposal,
  offerings,
  readOnly,
  onFetch,
  onTableReady,
  refetch,
  children,
  ...changeProps
}) => {
  const { pricesConcealed } = useRequestPresentation();
  // The filter form lives in the surrounding <Form>; its selected offering
  // narrows the query the table runs.
  const { values } = useFormState();
  const filter = useMemo(
    () =>
      values?.offering
        ? { offering_uuid: values.offering.offering_uuid }
        : undefined,
    [values],
  );

  const tableProps = useTable({
    table: 'ProposalResourcesList',
    fetchData: createFetcher(proposalProposalsResourcesList, {
      path: { uuid: proposal.uuid },
      // The rows as the columns read them: the API's type leaves more open.
    }) as unknown as Fetcher<ProposalResource>,
    filter,
    onFetch,
  });

  const ExpandableRow = useMemo(
    () => requestExpandableRowFor(proposal.uuid),
    [proposal.uuid],
  );
  const columns = useMemo(
    () =>
      resourceRequestColumns({
        offeringFilter: true,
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
        // Read-only, the bar has no filter to hold and only left a blank band.
        hasActionBar={!readOnly}
        cardBordered={false}
        // The step is already a card: this table adds no card and no insets of
        // its own, so it sits flush inside the step rather than reading as a
        // second panel nested in the first.
        className="border-0 shadow-none rounded-none"
        bodyClassName="p-0"
        headerClassName="mx-0"
        fullWidth
        filters={readOnly ? null : <CallOfferingFilter options={offerings} />}
        formId={FILTER_FORM_ID}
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

/** The resources a proposal asks for, with a menu to change each. */
export const ResourceRequestsTable: FC<ResourceRequestsTableProps> = (
  props,
) => (
  <Form onSubmit={NOOP_SUBMIT} subscription={{ values: true }}>
    {() => <RequestsTable {...props} />}
  </Form>
);
