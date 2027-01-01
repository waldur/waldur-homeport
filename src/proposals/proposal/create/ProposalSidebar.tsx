import { ComponentProps, FC } from 'react';

import { ProposalSidebar as SharedProposalSidebar } from 'waldur-proposals';

import { TosNotification } from '@/form/TosNotification';
import { useScrollSpyLink } from '@/navigation/ScrollSpyNav';
import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';

/** The shared panel, with this portal's links, settings and terms. */
export const ProposalSidebar: FC<
  Omit<
    ComponentProps<typeof SharedProposalSidebar>,
    'renderStepLink' | 'scrollContainer' | 'footer'
  >
> = (props) => {
  const renderStepLink = useScrollSpyLink();
  return (
    <PortalRequestPresentation>
      <SharedProposalSidebar
        {...props}
        renderStepLink={renderStepLink}
        footer={<TosNotification />}
      />
    </PortalRequestPresentation>
  );
};
