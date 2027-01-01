import { translate } from 'waldur-i18n-runtime';
import { CallProposalFieldConfig } from 'waldur-js-client';
import { StepDefinition } from 'waldur-wizard';

import { COMPLIANCE_STEP } from '../applicationForm/complianceCards';
import {
  asksForDuration,
  getFieldStates,
  getRequiredFields,
  getTrackedFields,
} from '../configuration/projectDetailsFields';

/** What draws each section of an application being filled in. */
export interface ProposalStepComponents {
  general: StepDefinition['component'];
  project: StepDefinition['component'];
  /** The application form without sections, as one card. */
  compliance: StepDefinition['component'];
  resources: StepDefinition['component'];
  team: StepDefinition['component'];
}

export interface ProposalStepsCall {
  /** Set when the call has an application form. */
  compliance_checklist?: string | null;
  proposal_field_config?: CallProposalFieldConfig;
  allowed_duration_months?: number[] | null;
}

interface ProposalStepsOptions {
  components: ProposalStepComponents;
  /** The deployment's project.science_domain feature. */
  scienceDomainsEnabled: boolean;
  /** Whether the checklist has a question the applicant must answer.
   * Without one the compliance step is optional: it neither blocks
   * submitting nor reads as complete. */
  complianceRequired?: boolean;
}

/** The sections of an application, in the order they are filled in. */
export const createProposalSteps = (
  call: ProposalStepsCall | undefined,
  {
    components,
    scienceDomainsEnabled,
    complianceRequired = true,
  }: ProposalStepsOptions,
): StepDefinition[] => {
  // Which fields the Project details step asks for, and which of them block
  // submission, is per-call configuration rather than a constant.
  const fieldStates = getFieldStates(
    call?.proposal_field_config,
    scienceDomainsEnabled,
  );
  const asksDuration = asksForDuration(call);
  const baseSteps: StepDefinition[] = [
    {
      label: translate('Details overview'),
      id: 'step-general',
      component: components.general,
    },
    {
      label: translate('Project details'),
      id: 'step-project',
      component: components.project,
      // Both lists have to agree with what the step renders: `requiredFields`
      // drives the "n/m filled" count and whether the step can ever report
      // complete, so a field listed here but not rendered parks the applicant
      // on a step with no field left to fill. Both helpers apply the same
      // visibility rules the step does.
      fields: getTrackedFields(fieldStates, asksDuration),
      required: true,
      requiredFields: getRequiredFields(fieldStates, asksDuration),
    },
    {
      label: translate('Resource requests'),
      id: 'step-resource-requests',
      component: components.resources,
      fields: ['resources', 'resources_init'],
      required: true,
      requiredFields: ['resources_init'], // Use resources_init as it holds actual resource requests
    },
    {
      label: translate('Project team'),
      id: 'step-team',
      component: components.team,
      fields: ['users'],
      required: true,
      requiredFields: ['users'],
    },
  ];

  // Add the application form's step when the call has one.
  if (call?.compliance_checklist) {
    const complianceStep: StepDefinition = {
      label: translate('Application form'),
      id: COMPLIANCE_STEP,
      component: components.compliance,
      fields: ['compliance_questions'], // Placeholder field for compliance questions
      required: complianceRequired,
      requiredFields: [], // Validation handled via backend completion status, not individual fields
    };

    // Insert compliance step after project details, before resource requests
    baseSteps.splice(2, 0, complianceStep);
  }

  return baseSteps;
};
