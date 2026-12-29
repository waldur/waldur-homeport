import { FC } from 'react';

import { RequestQuestionsPage } from 'waldur-proposals';
import { WizardFormStepProps } from 'waldur-wizard';

import { PortalAnswerComponents } from '@/proposals/proposal/StepChecklistSection';

export { missingAnswersReason } from 'waldur-proposals';

/** The shared questions page, with the portal's rich text answer. */
export const ResourceRequestWizardFormDetailsPage: FC<WizardFormStepProps> = (
  props,
) => (
  <PortalAnswerComponents>
    <RequestQuestionsPage {...props} />
  </PortalAnswerComponents>
);
