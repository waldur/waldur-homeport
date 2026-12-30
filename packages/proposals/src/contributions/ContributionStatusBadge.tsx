import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { StepContribution } from 'waldur-js-client';
import { Badge } from 'waldur-ui';

import { contributionStatusHint, contributionStatusLabel } from '../outcomes';

const STATUS_VARIANTS: Record<string, 'neutral' | 'info' | 'success'> = {
  pending: 'neutral',
  accepted: 'info',
  submitted: 'success',
};

/** How far the work on a contribution is; why it stopped is in its tooltip. */
export const ContributionStatusBadge: FC<{
  contribution: Pick<StepContribution, 'status' | 'reopening'>;
  stepActive: boolean;
  /** Whether others still have to approve it. */
  awaitingApproval?: boolean;
}> = ({ contribution, stepActive, awaitingApproval }) => {
  if (awaitingApproval) {
    return (
      <Badge variant="warning" size="sm" shape="pill" tone="outline">
        {translate('Awaiting approval')}
      </Badge>
    );
  }
  if (contribution.reopening?.is_being_revised) {
    return (
      <Badge variant="warning" size="sm" shape="pill" tone="outline">
        {translate('Being revised')}
      </Badge>
    );
  }
  return (
    <Badge
      variant={STATUS_VARIANTS[contribution.status] ?? 'neutral'}
      size="sm"
      shape="pill"
      tone="outline"
      tooltip={
        contributionStatusHint(contribution.status, stepActive) || undefined
      }
    >
      {contributionStatusLabel(contribution.status, stepActive)}
    </Badge>
  );
};
