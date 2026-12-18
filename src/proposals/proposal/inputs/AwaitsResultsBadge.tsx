import { FC } from 'react';

import { Badge } from 'waldur-ui';

import { translate } from '@/i18n';
import { Proposal } from '@/proposals/types';

/**
 * Marks what the call team already reads and the applicant does not: the call
 * shows it with the results. On a canceled proposal those never come.
 */
export const AwaitsResultsBadge: FC<{ proposal: Pick<Proposal, 'state'> }> = ({
  proposal,
}) => (
  <Badge variant="neutral" tone="outline">
    {proposal.state === 'canceled'
      ? translate(
          'Not shown to the applicant: the proposal ended before the results',
        )
      : translate('Shown to the applicant when the results are published')}
  </Badge>
);
