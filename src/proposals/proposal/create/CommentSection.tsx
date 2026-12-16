import { FC, ReactNode } from 'react';

import { PropertyItem } from 'waldur-ui';

import { Proposal, ProposalReview } from '@/proposals/types';
import { renderFieldOrDash } from '@/table/utils';

import { AddCommentButton } from '../create-review/AddCommentButton';
import { FieldReviewComments } from '../create-review/FieldReviewComments';

interface CommentSectionProps {
  proposal: Proposal;
  reviews?: ProposalReview[];
  valueField?: string;
  /** Shown instead of the proposal's own field, when the value is derived. */
  value?: ReactNode;
  commentField: string;
  label: string;
  tooltip?: string;
  onAddCommentClick?;
  /** Drawn as the value instead of text, e.g. a list of files. */
  children?: ReactNode;
}

/**
 * A row of the proposal's property list: the value, the reviewers' comments
 * on it under the value, and a button to add one. The caller holds the list.
 */
export const CommentSection: FC<CommentSectionProps> = ({
  proposal,
  valueField,
  value,
  commentField,
  label,
  tooltip,
  onAddCommentClick,
  reviews,
  children,
}) => {
  const shown =
    children ?? (value !== undefined ? value : proposal[valueField]);
  const hasComments = reviews?.some((review) => review?.[commentField]);
  return (
    <PropertyItem
      label={label}
      tooltip={tooltip}
      // Keeps the line breaks the applicant typed.
      valueClass="whitespace-pre-line"
      value={
        hasComments ? (
          <>
            {renderFieldOrDash(shown)}
            <FieldReviewComments
              reviews={reviews}
              fieldName={commentField}
              space={0}
              className="mt-3"
            />
          </>
        ) : (
          shown
        )
      }
      actions={
        onAddCommentClick && (
          <AddCommentButton
            review={reviews?.[0]}
            onClick={() => onAddCommentClick({ commentField, label })}
            size="sm"
          />
        )
      }
    />
  );
};
