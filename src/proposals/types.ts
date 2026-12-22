import {
  CallProposalFieldConfig,
  RequestedOffering,
  ProviderOfferingDetails as Offering,
  ProviderPlanDetails as Plan,
} from 'waldur-js-client';

import { Limits } from '@/marketplace/details/types';
import { AttributesType } from '@/marketplace/types';

export {
  type Proposal,
  ProposalReview,
  type ProtectedCall as Call,
} from 'waldur-js-client';

export type { ProposalFieldName, ProposalFieldState } from 'waldur-proposals';

export type ProposalFieldConfig = CallProposalFieldConfig;

export type { AllocationTime } from 'waldur-proposals';

export type CallState = 'active' | 'draft' | 'archived';

export type ProposalState =
  'draft' | 'submitted' | 'in_review' | 'accepted' | 'rejected' | 'canceled';

export type CallOfferingState = 'requested' | 'accepted' | 'canceled';

export interface CallOffering {
  url: string;
  uuid: string;
  attributes: AttributesType;
  call: string;
  call_name: string;
  created_by_email: string;
  created_by_name: string;
  description: string;
  offering: string;
  offering_uuid: string;
  offering_name: string;
  /** Plugin type; drives the per-type component filter a cost estimate needs. */
  offering_type?: string;
  provider_name: string;
  state: CallOfferingState;
  category_name?: string;
  plan: string;
  plan_details: Plan;
  options?: Offering['options'];
  components?: Offering['components'];
  /** Set by the call manager, seeded from the offering's upload requirement. */
  require_purchase_order?: boolean;
  /** The form whose questions each request for the offering answers; null
   * when the offering asks none. */
  request_checklist?: string | null;
  request_checklist_name?: string | null;
}

export interface CallOfferingFormData {
  offering: Offering;
  attributes: AttributesType;
  description: string;
  plan: Plan;
}

export interface ProposalResource {
  attributes: AttributesType;
  /** Requested component limits (e.g. { cpu_hours: 80000, storage: 500 });
   * a top-level field on the requested resource, not part of attributes. */
  limits?: Record<string, number>;
  /** What the offering's team recommends; null until it does, or for a viewer
   * who may not read it. */
  recommended_limits?: Record<string, number> | null;
  created_by: string;
  created_by_name: string;
  description: string;
  requested_offering: CallOffering;
  resource: any;
  url: string;
  uuid: string;
  /** Purchase order authorising the spend, collected before submission. */
  purchase_order_reference?: string;
  attachment?: string | null;
  /** Resolved server-side from the call entry, so the form need not re-derive it. */
  purchase_order_required?: boolean;
  has_purchase_order?: boolean;
}

export interface ProposalResourceFormData {
  offering: RequestedOffering;
  attributes: AttributesType;
  plan: Plan;
  limits?: Limits;
  purchase_order_reference?: string;
  /** Newly picked document; null means keep whatever is already stored. */
  attachment?: File | null;
}
