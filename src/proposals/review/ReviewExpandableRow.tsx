import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  type ProposalFieldLabels,
  type ProposalReview,
  proposalReviewsRetrieve,
} from 'waldur-js-client';

import {
  getFieldLabel,
  ReopenedNotice,
  useCallFieldLabels,
} from 'waldur-proposals';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { criterionLabel } from '@/proposals/review/criteriaScore';
import { overallScaleOf, reviewScaleOf } from '@/proposals/review/reviewScale';
import { ReviewScore } from '@/proposals/review/ReviewScore';
import { ExpandableContainer } from '@/table/ExpandableContainer';

// Per-field review comments, in display order. Only non-empty ones are shown.
const commentFields = (
  labels?: ProposalFieldLabels,
): {
  key: Extract<keyof ProposalReview, `comment_${string}`>;
  label: string;
}[] => [
  {
    key: 'comment_project_title',
    label: getFieldLabel('name', labels, translate('Project title')),
  },
  {
    key: 'comment_project_summary',
    label: getFieldLabel(
      'project_summary',
      labels,
      translate('Project summary'),
    ),
  },
  {
    key: 'comment_project_description',
    label: getFieldLabel(
      'description',
      labels,
      translate('Project description'),
    ),
  },
  {
    key: 'comment_project_supporting_documentation',
    label: getFieldLabel('supporting_documentation', labels),
  },
  { key: 'comment_resource_requests', label: translate('Resource requests') },
  { key: 'comment_team', label: translate('Team') },
];

/** Why a rejected review was closed; undefined where it was not recorded. */
const rejectionCauseLabel = (
  cause: ProposalReview['rejection_cause'],
): string | undefined => {
  switch (cause) {
    case 'declined':
      return translate('Declined by the reviewer');
    case 'expired':
      return translate('Not submitted before its deadline');
    case 'withdrawn':
      return translate('The reviewer joined the proposal team');
    case 'proposal_decided':
      return translate('The proposal was decided');
    case 'step_completed':
      return translate('The step was completed');
    default:
      return undefined;
  }
};

// Shared expandable content for a proposal review: fetches the full review on
// expand (list endpoints trim heavy fields) and shows the reviewer's score,
// public/private summary comments, timestamps, and per-section comments. Reused
// by the proposal Reviews popup, the admin reviews list, and the call-manage
// reviews list.
export const ReviewExpandableRow: FC<{
  row: ProposalReview;
  fetch?: any;
}> = ({ row }) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ReviewDetail', row.uuid],
    queryFn: () =>
      proposalReviewsRetrieve({ path: { uuid: row.uuid } }).then(
        (response) => response.data,
      ),
    refetchOnWindowFocus: false,
  });

  return (
    <ExpandableContainer>
      {isLoading ? (
        <LoadingSpinner />
      ) : error || !data ? (
        <LoadingErred
          message={translate('Unable to load the review details.')}
          loadData={refetch}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ReopenedNotice reopening={data.reopening} />
          <ReviewDetails review={data} />
        </div>
      )}
    </ExpandableContainer>
  );
};

// The review's score/comments block, reusable outside the expandable row
// (e.g. as a "Review from X" tab in the proposal details overview dialog).
export const ReviewDetails: FC<{ review: ProposalReview }> = ({ review }) => {
  const labels = useCallFieldLabels(review.call_uuid);
  const fieldComments = commentFields(labels).filter(
    (field) => review[field.key],
  );
  const criteria = [...(review.criteria ?? [])].sort(
    (a, b) => a.order - b.order,
  );

  const scale = reviewScaleOf(review);

  // Only for whom the API returns the reason, the call team: the applicant
  // never gets it.
  const showsRejection =
    review.state === 'rejected' && 'decline_reason' in review;

  const summaryItems = (
    <>
      {showsRejection && (
        <>
          <PropertyItem
            label={translate('Why it was closed')}
            value={rejectionCauseLabel(review.rejection_cause)}
          />
          <PropertyItem
            label={translate("Reviewer's reason")}
            value={review.decline_reason}
            hideIfEmpty={false}
          />
        </>
      )}
      <PropertyItem
        label={translate('Score')}
        value={
          review.summary_score !== null &&
          review.summary_score !== undefined ? (
            <ReviewScore
              value={review.summary_score}
              scale={overallScaleOf(review)}
              size={18}
              withNumber
            />
          ) : (
            '-'
          )
        }
      />
      {criteria.map((criterion) => {
        const score = review.criteria_scores?.[criterion.uuid];
        return (
          <PropertyItem
            key={criterion.uuid}
            label={criterionLabel(criterion, criteria)}
            value={
              score !== null && score !== undefined ? (
                <ReviewScore value={score} scale={scale} size={16} withNumber />
              ) : null
            }
            hideIfEmpty={false}
          />
        );
      })}
      <PropertyItem
        label={translate('Public comment')}
        value={review.summary_public_comment}
        hideIfEmpty={false}
      />
      {/* Only for whom the API returns it: the applicant never gets it. */}
      {'summary_private_comment' in review && (
        <PropertyItem
          label={translate('Private comment')}
          value={review.summary_private_comment}
          hideIfEmpty={false}
        />
      )}
      {review.created && (
        <PropertyItem
          label={translate('Created')}
          value={propVal.date(review.created, { precision: 'datetime' })}
        />
      )}
      {review.modified && review.modified !== review.created && (
        <PropertyItem
          label={translate('Last modified')}
          value={propVal.date(review.modified, { precision: 'datetime' })}
        />
      )}
    </>
  );

  if (fieldComments.length > 0) {
    return (
      <PropertyList as="div" variant="summary" className="flex flex-col gap-6">
        <div>
          <h6 className="mb-2.5">{translate('Summary')}</h6>
          <PropertyList.Section>{summaryItems}</PropertyList.Section>
        </div>
        <div>
          <h6 className="mb-2.5">{translate('Field comments')}</h6>
          <PropertyList.Section>
            {fieldComments.map((field) => (
              <PropertyItem
                key={field.key}
                label={field.label}
                value={review[field.key]}
              />
            ))}
          </PropertyList.Section>
        </div>
      </PropertyList>
    );
  }

  return (
    <PropertyList as="div" variant="summary">
      {summaryItems}
    </PropertyList>
  );
};
