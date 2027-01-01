import {
  createProposalSteps as createSharedProposalSteps,
  ProposalStepsCall,
} from 'waldur-proposals';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';

import { ProjectDetailsStep } from './ProjectDetailsStep';
import { ProposalComplianceStepExpanded } from './ProposalComplianceStepExpanded';
import { ProposalDetailsOverviewStep } from './ProposalDetailsOverviewStep';
import { ProposalTeamStep } from './ProposalTeamStep';
import { FormResourceRequestsStep } from './resource-requests-step/FormResourceRequestsStep';

/** The shared sections, drawn by the portal's components. */
export const createProposalSteps = (
  call?: ProposalStepsCall,
  options: { complianceRequired?: boolean } = {},
) =>
  createSharedProposalSteps(call, {
    ...options,
    scienceDomainsEnabled: isFeatureVisible(ProjectFeatures.science_domain),
    components: {
      general: ProposalDetailsOverviewStep,
      project: ProjectDetailsStep,
      compliance: ProposalComplianceStepExpanded,
      resources: FormResourceRequestsStep,
      team: ProposalTeamStep,
    },
  });
