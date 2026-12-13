import { StepDefinition } from 'waldur-wizard';

import { translate } from '@/i18n';

import { ProposalDetailsOverviewStep } from '../../create/ProposalDetailsOverviewStep';
import { FormResourceRequestsStep } from '../../create/resource-requests-step/FormResourceRequestsStep';

import { FormProjectDetailsStep } from './FormProjectDetailsStep';
import { ReviewActivityStep } from './ReviewActivityStep';
import { ReviewComplianceStep } from './ReviewComplianceStep';
import { ReviewTeamStep } from './ReviewTeamStep';

/** `withCompliance`: the proposal was submitted under an application form
 *  (see `proposalHasCompliance`), shown here as one card. */
export const createReviewSteps = (withCompliance = false): StepDefinition[] => {
  const steps: StepDefinition[] = [
    {
      label: translate('Details overview'),
      id: 'step-general',
      component: ProposalDetailsOverviewStep,
    },
    {
      label: translate('Project details'),
      id: 'step-project',
      component: FormProjectDetailsStep,
    },
    {
      label: translate('Resource requests'),
      id: 'step-resource-requests',
      component: FormResourceRequestsStep,
    },
    {
      label: translate('Project team'),
      id: 'step-team',
      component: ReviewTeamStep,
    },
    {
      label: translate('Activity'),
      id: 'step-activity',
      component: ReviewActivityStep,
    },
  ];

  // Same position as in the applicant's form: after project details.
  if (withCompliance) {
    steps.splice(2, 0, {
      label: translate('Application form'),
      id: 'step-compliance',
      component: ReviewComplianceStep,
    });
  }

  return steps;
};
