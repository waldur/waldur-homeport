import { FC } from 'react';

import { AlertItem } from 'waldur-ui';

import { translate } from '@/i18n';
import { CoiDeclaration } from '@/proposals/coi-declaration/CoiDeclaration';
import { ProposalReview } from '@/proposals/types';
import { isOwnReview, isReviewInFinalState } from '@/proposals/utils';
import { useUser } from '@/workspace/hooks';

interface ConflictOfInterestNoticeProps {
  review: ProposalReview;
}

/**
 * Says up front that this call expects a conflict-of-interest declaration.
 *
 * The attestation itself lives in the submit dialog because the backend only
 * accepts `coi_confirmed` through the submit action — which means a reviewer
 * met the question after reading the applicant's summary, team and budget,
 * i.e. after seeing everything the declaration exists to protect. Stating the
 * expectation before the proposal body at least lets a conflicted reviewer
 * stop and decline instead of reading on.
 */
export const ConflictOfInterestNotice: FC<ConflictOfInterestNoticeProps> = ({
  review,
}) => {
  const user = useUser();
  if (
    !review?.coi_confirmation_required ||
    review.coi_confirmed ||
    isReviewInFinalState(review.state)
  ) {
    return null;
  }

  return (
    <AlertItem
      variant="warning"
      type="floating"
      className="mb-4"
      title={translate('This call requires a conflict of interest declaration')}
      body={
        <>
          {isOwnReview(user, review)
            ? translate(
                'You will be asked to confirm you have no conflict of interest with this proposal before your review can be submitted. If you do have one, decline the review now rather than reading further.',
              )
            : translate(
                'The reviewer will be asked to confirm they have no conflict of interest with this proposal before the review can be submitted.',
              )}
          {review.coi_declaration_text ? (
            <div className="mt-2.5">
              <CoiDeclaration
                text={review.coi_declaration_text}
                fallback={null}
              />
            </div>
          ) : null}
        </>
      }
    />
  );
};
