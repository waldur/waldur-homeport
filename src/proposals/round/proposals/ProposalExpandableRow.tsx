import { useQuery } from '@tanstack/react-query';
import React, { useMemo } from 'react';
import {
  Proposal,
  ProposalReview,
  proposalProposalsChecklistRetrieve,
  proposalReviewsList,
} from 'waldur-js-client';

import { isDisplayOnlyQuestionType } from 'waldur-projects';
import {
  getAnsweredForm,
  getFieldLabel,
  useCallFieldLabels,
} from 'waldur-proposals';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { SHORT_STALE_TIME } from '@/core/constants';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { CHECKLIST_NO_CONFIGURED_MSG } from '@/marketplace-checklist/constants';
import { propVal } from '@/property/propertyFields';
import { splitEmailList } from '@/proposals/emailList';
import { useProposalStepOwner } from '@/proposals/manage/ProposalStepCell';
import { ComplianceAnswers } from '@/proposals/proposal/create/ComplianceAnswers';
import { overallScaleOf } from '@/proposals/review/reviewScale';
import { ReviewScore } from '@/proposals/review/ReviewScore';
import { ReviewStateRenderer } from '@/proposals/review/ReviewStateRenderer';
import { createFetcher } from '@/table/api';
import { EmbeddedTabs } from '@/table/EmbeddedTabs';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';

import { ProposalReviewsRowActions } from './ProposalReviewsRowActions';

interface ProposalExpandableRowProps {
  row: Proposal;
}

/** Add a review name for each review (Review 1, Review 2, ...) */
const dataParser = (data: ProposalReview[], query) => {
  const { page = 1, page_size = 5 } = query;
  return data.map((review, index) => {
    const num = (page - 1) * page_size + index + 1;
    Object.assign(review, {
      name: translate('Review, {index}', { index: num }),
    });
    return review;
  });
};

const renderReviewScoreField = ({ row }) => {
  // A draft score (in review) would read as a final rating, so only a
  // submitted review shows its score.
  if (row.state !== 'submitted') {
    return null;
  }
  return <ReviewScore value={row.summary_score} scale={overallScaleOf(row)} />;
};

export const ProposalExpandableRow: React.FC<ProposalExpandableRowProps> = ({
  row,
}) => {
  const labels = useCallFieldLabels(row.call_uuid);
  const filter = useMemo(() => ({ proposal_uuid: row.uuid }), [row]);
  // Who owes the next move on the step the list names.
  const owner = useProposalStepOwner(
    row.call_uuid,
    row.workflow_step,
    row.decision_held,
  );
  const tableProps = useTable({
    table: 'ProposalReviewsList' + row.uuid,
    fetchData: createFetcher(proposalReviewsList, { parser: dataParser }),
    filter,
  });

  // Fetch compliance checklist data
  const { data: checklistData } = useQuery({
    queryKey: ['ProposalChecklistExpanded', row.uuid],
    queryFn: () =>
      // Only the questions shown for the answers given, as in the proposal's
      // own compliance section.
      proposalProposalsChecklistRetrieve({ path: { uuid: row.uuid } })
        .then((response) => response.data)
        .catch((err) => {
          // Handle "No checklist configured" gracefully
          if (
            err.response?.status === 400 &&
            err.response?.data?.detail === CHECKLIST_NO_CONFIGURED_MSG
          ) {
            return null;
          }
          return null; // Silently fail for other errors in expandable row
        }),
    staleTime: SHORT_STALE_TIME,
  });

  const answeredForm = useMemo(
    () => getAnsweredForm(checklistData?.questions ?? []),
    [checklistData],
  );
  const reviewsCount = tableProps.pagination.resultCount ?? 0;
  // Titles, instructions and sections are not questions to count.
  const questionsCount = (checklistData?.questions || []).filter(
    (q) => !isDisplayOnlyQuestionType(q.question_type),
  ).length;

  const columns = [
    {
      title: translate('Review'),
      render: ({ row: review }) => (
        <Link
          state="proposal-review"
          params={{ review_uuid: review.uuid }}
          label={review.name} // Generated in frontend
        />
      ),
    },
    {
      title: translate('Reviewer'),
      render: ({ row }) =>
        row.reviewer_full_name || row.anonymous_reviewer_name,
    },
    {
      title: translate('Status'),
      render: ReviewStateRenderer,
    },
    {
      title: translate('Score'),
      render: renderReviewScoreField,
    },
  ];

  const stage = (row.status_labels ?? [])
    .map((entry) => entry.label)
    .filter(Boolean);
  const reviewsTable = (
    <Table
      {...tableProps}
      columns={columns}
      minHeight="auto"
      hideRefresh
      verboseName={translate('Reviews')}
      equalColWidth
      hasActionBar={false}
      rowActions={ProposalReviewsRowActions}
      showPageSizeSelector
      initialPageSize={5}
    />
  );

  return (
    <ExpandableContainer>
      <PropertyList variant="summary">
        <PropertyItem
          label={translate('Current stage')}
          value={propVal.list(stage)}
        />
        {owner ? (
          <PropertyItem label={translate('Responsible')} value={owner} />
        ) : null}
        <PropertyItem
          label={getFieldLabel(
            'project_summary',
            labels,
            translate('Project summary'),
          )}
          value={row.project_summary}
          className="mb-2.5"
        />
        <PropertyItem
          label={getFieldLabel('contact_emails', labels)}
          value={propVal.list(splitEmailList(row.contact_emails))}
          className="mb-2.5"
        />
      </PropertyList>

      {reviewsCount === 0 && !checklistData ? (
        reviewsTable
      ) : (
        <EmbeddedTabs
          // One frame round the strip and its table, as other expanded rows.
          framed
          defaultValue="reviews"
          tabs={[
            {
              key: 'reviews',
              title: translate('Reviews'),
              count: reviewsCount,
              content: reviewsTable,
            },
            {
              key: 'compliance',
              title: translate('Application form'),
              count: questionsCount,
              hidden: !checklistData,
              content: (
                // Inset as the Reviews tab's rows are, inside the tabs'
                // shared frame.
                <div className="px-5">
                  <ComplianceAnswers {...answeredForm} />
                </div>
              ),
            },
          ]}
          // Only the open tab: the Application form tab lists every answer of
          // the call's form, often a hundred or more, and laid out behind an
          // empty Reviews tab it made that tab several screens tall.
          keepTallest={false}
        />
      )}
    </ExpandableContainer>
  );
};
