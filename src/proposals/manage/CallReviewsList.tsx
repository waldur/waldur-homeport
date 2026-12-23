import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  proposalReviewsList,
  proposalReviewsFacetsList,
} from 'waldur-js-client';

import { Menu } from 'waldur-ui';

import { Link } from '@/core/Link';
import { downloadFile } from '@/form/upload/FileDownloader';
import { translate } from '@/i18n';
import { EndingField } from '@/proposals/EndingField';
import { ReviewExpandableRow } from '@/proposals/review/ReviewExpandableRow';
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
import { useUser } from '@/workspace/hooks';

import { ReviewsRowActions } from '../review/ReviewsRowActons';
import { ReviewStateRenderer } from '../review/ReviewStateRenderer';
import { Call } from '../types';
import { canExportCall } from '../utils';

import { buildCallExportUrl } from './callExportUrl';
import { usePanelExport } from './usePanelExport';

// Counts what each filter can still take; see '@/table/facets'.
const reviewFacets = { fetch: proposalReviewsFacetsList };

interface CallReviewsListProps {
  call: Call;
}

const mandatoryFields = ['uuid', 'proposal_name', 'state'];

export const CallReviewsList: FC<CallReviewsListProps> = ({ call }) => {
  const values = useFilterValues(`CallReviewsList-${call.uuid}`);

  const formFilters = useMemo(
    () => selectProposalReviewsFilter(values),
    [values],
  );

  const filter = useMemo(
    () => ({ call_uuid: call.uuid, ...formFilters }),
    [call.uuid, formFilters],
  );

  const user = useUser();
  const canExport = canExportCall(user, call);

  // Written by the server: reviewer, score and comment for every review of the
  // call, not just the page on screen.
  const fullExport = useMemo(
    () => ({
      label: translate('Full report'),
      description: translate(
        'Every review of the call, with reviewer, score and public comment.',
      ),
      download: ({ query, signal }) =>
        downloadFile(
          buildCallExportUrl(
            call,
            'export-reviews',
            'review_state',
            formFilters,
            query,
          ),
          `${call.slug || call.uuid}-reviews.csv`,
          signal,
        ),
    }),
    [call, formFilters],
  );

  // Every contribution to the call's steps -- individual and consolidated
  // reports, technical assessments -- with the answers to the steps' forms:
  // most of an evaluation is not a review.
  const downloadEvaluations = usePanelExport(call);
  const evaluationsFilter = useMemo(
    () => ({
      round_uuid: formFilters.round_uuid,
      proposal_uuid: formFilters.proposal_uuid,
    }),
    [formFilters.round_uuid, formFilters.proposal_uuid],
  );

  const tableProps = useTable({
    table: `CallReviewsList-${call.uuid}`,
    syncFiltersToURL: true,
    filter,
    fetchData: createFetcher(proposalReviewsList),
    facets: reviewFacets,
    queryField: 'proposal_name',
    mandatoryFields,
  });

  return (
    <Table<ProposalReview>
      {...tableProps}
      id="reviews"
      columns={[
        {
          title: translate('Proposal'),
          render: ({ row }) => (
            <Link
              state="call-management.proposal-details"
              params={{
                proposal_uuid: row.proposal_uuid,
                uuid: call.customer_uuid,
                review_uuid: row.uuid,
              }}
              label={row.proposal_name}
            />
          ),
          keys: ['proposal_name', 'proposal_uuid'],
          id: 'proposal',
          filter: 'proposal',
          inlineFilter: (row) => ({
            name: row.proposal_name,
            uuid: row.proposal_uuid,
          }),
        },
        {
          title: translate('Reviewer'),
          render: ({ row }) => <>{renderFieldOrDash(row.reviewer_full_name)}</>,
          keys: ['reviewer_full_name', 'reviewer_uuid'],
          id: 'reviewer',
          filter: 'reviewer',
          inlineFilter: (row) => ({
            full_name: row.reviewer_full_name,
            uuid: row.reviewer_uuid,
          }),
        },
        {
          title: translate('Round ID'),
          render: ({ row }) => <>{renderFieldOrDash(row.round_slug)}</>,
          copyField: (row) => row.round_slug || '',
          keys: ['round_slug', 'round_uuid'],
          id: 'round',
          filter: 'round',
          inlineFilter: (row) => ({
            name: row.round_slug,
            uuid: row.round_uuid,
          }),
        },
        {
          title: translate('Review due'),
          render: ({ row }) => <EndingField endDate={row.review_end_date} />,
          keys: ['review_end_date'],
          id: 'review_due',
        },
        {
          title: translate('State'),
          render: ReviewStateRenderer,
          keys: ['state', 'reopening'],
          id: 'state',
          filter: 'state',
          inlineFilter: (row) =>
            ProposalReviewStateOptions.filter((s) => s.value === row.state),
        },
      ]}
      title={translate('Reviews')}
      hasQuery
      verboseName={translate('Reviews')}
      rowActions={ReviewsRowActions}
      filters={<ProposalReviewsFilter callUuid={call.uuid} hideCall />}
      expandableRow={ReviewExpandableRow}
      formId={ProposalReviewsFilterFormId}
      enableExport
      fullExport={canExport ? fullExport : undefined}
      tableActions={
        canExport ? (
          <Menu>
            <Menu.TriggerButton variant="tertiary" size="sm">
              <DownloadSimpleIcon weight="bold" />
              {translate('Evaluations')}
            </Menu.TriggerButton>
            <Menu.Content look="actions" side="bottom">
              <Menu.Item
                onSelect={() =>
                  downloadEvaluations(
                    'export-evaluations',
                    'xlsx',
                    undefined,
                    evaluationsFilter,
                  )
                }
              >
                {translate('Every step contribution (Excel)')}
              </Menu.Item>
              <Menu.Item
                onSelect={() =>
                  downloadEvaluations(
                    'export-evaluations',
                    'csv',
                    undefined,
                    evaluationsFilter,
                  )
                }
              >
                {translate('Every step contribution (CSV)')}
              </Menu.Item>
            </Menu.Content>
          </Menu>
        ) : undefined
      }
    />
  );
};
