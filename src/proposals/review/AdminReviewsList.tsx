import { FC, useMemo } from 'react';
import {
  proposalReviewsList,
  proposalReviewsFacetsList,
} from 'waldur-js-client';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { EndingField } from '@/proposals/EndingField';
import { ProposalReview } from '@/proposals/types';
import { createFetcher } from '@/table/api';
import {
  ProposalReviewsFilter,
  selectProposalReviewsFilter,
  ProposalReviewStateOptions,
  ProposalReviewsFilterFormId,
} from '@/table/generated/ProposalReviewsFilter';
import Table from '@/table/Table';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { ReviewExpandableRow } from './ReviewExpandableRow';
import { ReviewsRowActions } from './ReviewsRowActons';
import { ReviewStateRenderer } from './ReviewStateRenderer';

// Counts what each filter can still take; see '@/table/facets'.
const reviewFacets = { fetch: proposalReviewsFacetsList };

const mandatoryFields = ['uuid', 'proposal_name', 'state'];

export const AdminReviewsList: FC = () => {
  const values = useFilterValues('AdminReviewsList');

  const filter = useMemo(() => selectProposalReviewsFilter(values), [values]);

  const tableProps = useTable({
    table: 'AdminReviewsList',
    syncFiltersToURL: true,
    fetchData: createFetcher(proposalReviewsList),
    facets: reviewFacets,
    queryField: 'proposal_name',
    filter,
    mandatoryFields,
  });

  return (
    <Table<ProposalReview>
      {...tableProps}
      columns={[
        {
          title: translate('UUID'),
          render: ({ row }) => <>{row.uuid}</>,
          keys: ['uuid'],
          id: 'uuid',
          optional: true,
        },
        {
          title: translate('Proposal'),
          render: ({ row }) => (
            <Link
              state="proposal-review"
              params={{ review_uuid: row.uuid }}
              label={row.proposal_name}
            />
          ),
          keys: ['proposal_name'],
          id: 'proposal',
        },
        {
          title: translate('State'),
          render: ReviewStateRenderer,
          filter: 'state',
          inlineFilter: (row) =>
            ProposalReviewStateOptions.filter((s) => s.value === row.state),
          keys: ['state', 'reopening'],
          id: 'state',
        },
        {
          // The reviewer's own organisation, under their name.
          title: translate('Reviewer'),
          render: ({ row }) => (
            <div className="flex flex-col">
              <span>{renderFieldOrDash(row.reviewer_full_name)}</span>
              {row.reviewer_organization ? (
                <span className="text-quaternary">
                  {row.reviewer_organization}
                </span>
              ) : null}
            </div>
          ),
          keys: ['reviewer_full_name', 'reviewer_organization'],
          id: 'reviewer',
        },
        {
          title: translate('Call'),
          render: ({ row }) => (
            <Link
              state="protected-call.main"
              params={{ call_uuid: row.call_uuid }}
              label={row.call_name}
            />
          ),
          filter: 'call',
          inlineFilter: (row) => ({ name: row.call_name, uuid: row.call_uuid }),
          keys: ['call_name'],
          id: 'call',
        },
        {
          title: translate('Round'),
          render: ({ row }) => <>{renderFieldOrDash(row.round_name)}</>,
          keys: ['round_name', 'round_uuid'],
          id: 'round',
          filter: 'round',
          inlineFilter: (row) => ({
            name: row.round_name,
            uuid: row.round_uuid,
          }),
        },
        {
          title: translate('Review due'),
          render: ({ row }) => <EndingField endDate={row.review_end_date} />,
          keys: ['review_end_date'],
          id: 'review_due',
        },
      ]}
      title={translate('All reviews')}
      verboseName={translate('Reviews')}
      standalone
      hasQuery={true}
      filters={<ProposalReviewsFilter />}
      rowActions={ReviewsRowActions}
      expandableRow={ReviewExpandableRow}
      showPageSizeSelector={true}
      hasOptionalColumns
      formId={ProposalReviewsFilterFormId}
    />
  );
};
