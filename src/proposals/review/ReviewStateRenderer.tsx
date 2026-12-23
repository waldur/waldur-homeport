import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';

import { formatReviewState, getReviewStateBadgeVariant } from '../utils';

export const ReviewStateRenderer = (props) => {
  const variant = getReviewStateBadgeVariant(props.row.state);
  return (
    <StateIndicator
      variant={variant}
      label={
        // Submitted before, and reopened for changes since.
        props.row.reopening?.is_being_revised
          ? translate('Being revised')
          : formatReviewState(props.row.state)
      }
      tone="outline"
      shape="pill"
    />
  );
};
