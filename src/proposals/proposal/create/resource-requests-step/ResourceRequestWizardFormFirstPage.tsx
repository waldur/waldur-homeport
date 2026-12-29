import { FC } from 'react';

import { RequestOfferingPage } from 'waldur-proposals';
import { WizardFormStepProps } from 'waldur-wizard';

import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';

/** The shared offering page, with this portal's settings. */
export const ResourceRequestWizardFormFirstPage: FC<WizardFormStepProps> = (
  props,
) => (
  <PortalRequestPresentation>
    <RequestOfferingPage {...props} />
  </PortalRequestPresentation>
);
