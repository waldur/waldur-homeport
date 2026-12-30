import { ComponentProps, FC } from 'react';

import { ProposalCostTotal as SharedProposalCostTotal } from 'waldur-proposals';

import { PortalRequestPresentation } from './PortalRequestPresentation';

/** The shared component, with this portal's settings. */
export const ProposalCostTotal: FC<
  ComponentProps<typeof SharedProposalCostTotal>
> = (props) => (
  <PortalRequestPresentation>
    <SharedProposalCostTotal {...props} />
  </PortalRequestPresentation>
);
