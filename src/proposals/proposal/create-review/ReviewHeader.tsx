import { Badge } from 'waldur-ui';

import { translate } from '@/i18n';
import { Proposal, ProposalReview } from '@/proposals/types';
import {
  formatReviewState,
  getReviewStateBadgeVariant,
  isOwnReview,
  isReviewInFinalState,
} from '@/proposals/utils';
import { WorkflowStepBadge } from '@/proposals/workflow/WorkflowStepBadge';
import { useUser } from '@/workspace/hooks';

import { EntityHeader } from '../EntityHeader';

interface ReviewHeaderProps {
  review: ProposalReview;
  proposal: Proposal;
  className?: string;
}

export const ReviewHeader = ({
  review,
  proposal,
  className,
}: ReviewHeaderProps) => {
  const variant = getReviewStateBadgeVariant(review.state);
  const disabled = isReviewInFinalState(review.state);
  const user = useUser();

  // The instructions are the reviewer's; a call manager or staff opening
  // someone else's review is told whose it is instead.
  const helpText = disabled
    ? undefined
    : isOwnReview(user, review)
      ? translate(
          'Please review the application below. If you want to add a comment to a specific field, click on the comment action in the corresponding field.',
        )
      : translate(
          "You are viewing another reviewer's review. Their comments on specific fields are shown under those fields.",
        );

  return (
    <EntityHeader
      title={proposal.name}
      slug={proposal.slug}
      badge={
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge variant={variant} shape="pill" tone="outline">
            {formatReviewState(review.state)}
          </Badge>
          <WorkflowStepBadge proposalUuid={proposal.uuid} />
        </div>
      }
      helpText={helpText}
      className={className}
    />
  );
};
