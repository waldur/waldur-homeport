import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';

import { formatOwnReviewState, getReviewStateBadgeVariant } from '../utils';

/**
 * State of a review as its own reviewer sees it — what they still owe rather
 * than what the proposal is going through.
 */
export const OwnReviewStateRenderer = (props) => (
  <StateIndicator
    variant={getReviewStateBadgeVariant(props.row.state)}
    label={
      props.row.reopening?.is_being_revised
        ? translate('Changes requested')
        : formatOwnReviewState(props.row.state)
    }
    tone="outline"
    shape="pill"
  />
);
