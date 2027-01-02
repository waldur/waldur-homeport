import { ComponentProps, FC } from 'react';

import { WithdrawProposalAction as SharedWithdrawProposalAction } from 'waldur-proposals';

import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';
import { useUser } from '@/workspace/hooks';

import { canWithdrawProposal } from '../team/teamRules';

/** The shared way out of a submitted proposal, for the portal's user. */
export const WithdrawProposalAction: FC<
  Omit<ComponentProps<typeof SharedWithdrawProposalAction>, 'canWithdraw'>
> = (props) => {
  const user = useUser();
  return (
    <PortalRequestPresentation>
      <SharedWithdrawProposalAction
        {...props}
        canWithdraw={canWithdrawProposal(user, props.proposal)}
      />
    </PortalRequestPresentation>
  );
};
