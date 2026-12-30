import {
  ProviderOfferingDetails,
  ProviderPlanDetails,
  RequestedOfferingStates,
} from 'waldur-js-client';

/** The call's entry of an offering, as a request carries it. */
export interface CallOffering {
  url: string;
  uuid: string;
  attributes: Record<string, any>;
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
  state: RequestedOfferingStates;
  category_name?: string;
  plan: string;
  plan_details: ProviderPlanDetails;
  options?: ProviderOfferingDetails['options'];
  components?: ProviderOfferingDetails['components'];
  /** Set by the call manager, seeded from the offering's upload requirement. */
  require_purchase_order?: boolean;
  /** The form whose questions each request for the offering answers; null
   * when the offering asks none. */
  request_checklist?: string | null;
  request_checklist_name?: string | null;
}

/** A resource a proposal asks for, as the requests table lists it. */
export interface ProposalResource {
  attributes: Record<string, any>;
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
  /** The call's template it was made from, by its address. */
  call_resource_template?: string | null;
  url: string;
  uuid: string;
  /** Purchase order authorising the spend, collected before submission. */
  purchase_order_reference?: string;
  attachment?: string | null;
  /** Resolved server-side from the call entry, so the form need not re-derive it. */
  purchase_order_required?: boolean;
  has_purchase_order?: boolean;
}
