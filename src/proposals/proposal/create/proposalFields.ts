import {
  getFieldStates as getCallFieldStates,
  isFieldVisible,
} from 'waldur-proposals';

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
  PROPOSAL_FIELD_MAX_LENGTH,
} from 'waldur-proposals';

/** What the call asks for (see waldur-proposals), on this deployment. */
export const getFieldStates = (
  config?: ProposalFieldConfig,
  scienceDomainsEnabled = isFeatureVisible(ProjectFeatures.science_domain),
): Record<ProposalFieldName, ProposalFieldState> =>
  getCallFieldStates(config, scienceDomainsEnabled);

/**
 * Whether a read-only view should render a configurable field.
 *
 * A field the call does not ask for is skipped — unless the proposal already
 * carries a value for it, which happens when the call dropped the field after
 * that proposal was written. Reviewers and managers keep seeing what an
 * applicant actually submitted; nothing new is offered for a question the call
 * no longer asks.
 */
export const shouldRenderField = (
  states: Record<ProposalFieldName, ProposalFieldState>,
  field: ProposalFieldName,
  value: unknown,
): boolean => {
  if (isFieldVisible(states, field)) {
    return true;
  }
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
};
