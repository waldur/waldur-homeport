import { FC } from 'react';

import { RequestAmountsPage } from 'waldur-proposals';
import { WizardFormStepProps } from 'waldur-wizard';

import { PortalRequestForm } from '@/proposals/PortalRequestForm';

/** The shared amounts page, with what the portal adds to it. */
export const ResourceRequestWizardFormSecondPage: FC<WizardFormStepProps> = (
  props,
) => (
  <PortalRequestForm>
    <RequestAmountsPage {...props} />
  </PortalRequestForm>
);
