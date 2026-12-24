import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { StepContribution } from 'waldur-js-client';
import { Badge } from 'waldur-ui';

import { isOverruled } from './assessments';

/**
 * Which of an offering's several assessments stands: the one picked, and, on
 * the offering's own, that another does -- its team may not read which.
 */
export const StandingBadge: FC<{
  assessment: Pick<
    StepContribution,
    'is_additional' | 'is_picked' | 'stands' | 'status'
  >;
}> = ({ assessment }) =>
  assessment.is_picked ? (
    <Badge
      variant="info"
      size="sm"
      shape="pill"
      tone="outline"
      tooltip={translate(
        'Of the offering’s several assessments, this one stands.',
      )}
    >
      {translate('Picked')}
    </Badge>
  ) : isOverruled(assessment) ? (
    <Badge
      variant="neutral"
      size="sm"
      shape="pill"
      tone="outline"
      tooltip={translate(
        'Another assessment of the offering was picked and stands instead.',
      )}
    >
      {translate('Not picked')}
    </Badge>
  ) : null;
