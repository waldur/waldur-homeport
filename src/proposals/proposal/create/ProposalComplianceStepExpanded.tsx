import { FC } from 'react';

import { ComplianceFormStep } from 'waldur-proposals';
import { StepComponentProps } from 'waldur-wizard';

// Registers the API error formatter the step's error toast uses.
import '@/store/notify';

import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';

import { PortalAnswerComponents } from './ChecklistQuestionInput';

/** The shared step, with the portal's rich text answer and wording. */
export const ProposalComplianceStepExpanded: FC<StepComponentProps> = (
  props,
) => (
  <PortalRequestPresentation>
    <PortalAnswerComponents>
      <ComplianceFormStep {...props} />
    </PortalAnswerComponents>
  </PortalRequestPresentation>
);
