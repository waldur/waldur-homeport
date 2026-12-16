import { ChatDotsIcon } from '@phosphor-icons/react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { ProposalReview } from '@/proposals/types';
import { isReviewInFinalState } from '@/proposals/utils';

export const AddCommentButton = ({
  review,
  onClick,
  className = undefined,
  size = 'lg',
}: {
  /** The viewer's review: a finished one takes no more comments. */
  review?: ProposalReview;
  onClick: () => void;
  className?: string;
  /** `sm` in a property list row, as its other row actions. */
  size?: 'sm' | 'lg';
}) => {
  const disabled = isReviewInFinalState(review?.state);

  return (
    <BaseButton
      onClick={onClick}
      iconNode={<ChatDotsIcon weight="bold" />}
      variant="text-primary"
      disabled={disabled}
      tooltip={translate('Add comment')}
      className={className}
      size={size}
    />
  );
};
