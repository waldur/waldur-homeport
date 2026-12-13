import { StepDefinition } from 'waldur-wizard';

import { translate } from '@/i18n';
import { Call, ProposalFieldConfig } from '@/proposals/types';

import { ComplianceCard } from './complianceCards';
import { ComplianceCardStep } from './ComplianceCardStep';
import { ProjectDetailsStep } from './ProjectDetailsStep';
import { ProposalComplianceStepExpanded } from './ProposalComplianceStepExpanded';
import { ProposalDetailsOverviewStep } from './ProposalDetailsOverviewStep';
import {
  asksForDuration,
  getFieldStates,
  getRequiredFields,
  getTrackedFields,
} from './proposalFields';
import { ProposalTeamStep } from './ProposalTeamStep';
import { FormResourceRequestsStep } from './resource-requests-step/FormResourceRequestsStep';

/** A card of a call's form that has sections, in place of the single
 * compliance step. */
export const createComplianceCardStep = (
  card: ComplianceCard,
): StepDefinition => ({
  label: card.title,
  id: card.id,
  component: ComplianceCardStep,
  required: card.required,
  params: { card },
});

export const createProposalSteps = (
  call?: Pick<Call, 'compliance_checklist'> & {
    proposal_field_config?: ProposalFieldConfig;
    allowed_duration_months?: number[] | null;
  },
  {
    complianceRequired = true,
  }: {
    /** Whether the checklist has a question the applicant must answer.
     * Without one the compliance step is optional: it neither blocks
     * submitting nor reads as complete. */
    complianceRequired?: boolean;
  } = {},
): StepDefinition[] => {
  // Which fields the Project details step asks for, and which of them block
  // submission, is per-call configuration rather than a constant.
  const fieldStates = getFieldStates(call?.proposal_field_config);
  const asksDuration = asksForDuration(call);
  const baseSteps: StepDefinition[] = [
    {
      label: translate('Details overview'),
      id: 'step-general',
      component: ProposalDetailsOverviewStep,
    },
    {
      label: translate('Project details'),
      id: 'step-project',
      component: ProjectDetailsStep,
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
      component: FormResourceRequestsStep,
      fields: ['resources', 'resources_init'],
      required: true,
      requiredFields: ['resources_init'], // Use resources_init as it holds actual resource requests
    },
    {
      label: translate('Project team'),
      id: 'step-team',
      component: ProposalTeamStep,
      fields: ['users'],
      required: true,
      requiredFields: ['users'],
    },
  ];

  // Add the compliance step when the call has a compliance checklist.
  if (call?.compliance_checklist) {
    const complianceStep: StepDefinition = {
      label: translate('Compliance checklist'),
      id: 'step-compliance',
      component: ProposalComplianceStepExpanded,
      fields: ['compliance_questions'], // Placeholder field for compliance questions
      required: complianceRequired,
      requiredFields: [], // Validation handled via backend completion status, not individual fields
    };

    // Insert compliance step after project details, before resource requests
    baseSteps.splice(2, 0, complianceStep);
  }

  return baseSteps;
};
