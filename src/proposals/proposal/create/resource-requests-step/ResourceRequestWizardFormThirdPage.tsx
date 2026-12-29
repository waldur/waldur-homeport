import { FC } from 'react';

import { RequestOptionsPage } from 'waldur-proposals';
import { WizardFormStepProps } from 'waldur-wizard';

import { PortalRequestForm } from '@/proposals/PortalRequestForm';

/** The shared options page, with what the portal adds to it. */
export const ResourceRequestWizardFormThirdPage: FC<WizardFormStepProps> = (
  props,
) => (
  <PortalRequestForm>
    <RequestOptionsPage {...props} />
  </PortalRequestForm>
);
