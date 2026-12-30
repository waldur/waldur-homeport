import {
  CallProposalFieldConfig,
  ProviderOfferingDetails as Offering,
  ProviderPlanDetails as Plan,
  CallStates,
  ProposalStates,
  RequestedOfferingStates,
} from 'waldur-js-client';

import { AttributesType } from '@/marketplace/types';

export {
  type Proposal,
  ProposalReview,
  type ProtectedCall as Call,
} from 'waldur-js-client';

export type { ProposalFieldName, ProposalFieldState } from 'waldur-proposals';

export type ProposalFieldConfig = CallProposalFieldConfig;

export type {
  AllocationTime,
  CallOffering,
  ProposalResource,
} from 'waldur-proposals';

export type CallState = CallStates;

export type ProposalState = ProposalStates;

export type CallOfferingState = RequestedOfferingStates;

export interface CallOfferingFormData {
  offering: Offering;
  attributes: AttributesType;
  description: string;
  plan: Plan;
}
