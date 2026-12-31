import { getFieldStates as getCallFieldStates } from 'waldur-proposals';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import {
  ProposalFieldConfig,
  ProposalFieldName,
  ProposalFieldState,
} from '@/proposals/types';

export {
  asksForDuration,
  getMinimumDocuments,
  getRequiredFields,
  getTrackedFields,
  isFieldRequired,
  isFieldVisible,
  isProposalFieldFilled,
  shouldRenderField,
} from 'waldur-proposals';

/** What the call asks for (see waldur-proposals), on this deployment. */
export const getFieldStates = (
  config?: ProposalFieldConfig,
  scienceDomainsEnabled = isFeatureVisible(ProjectFeatures.science_domain),
): Record<ProposalFieldName, ProposalFieldState> =>
  getCallFieldStates(config, scienceDomainsEnabled);
