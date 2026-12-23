import { Customer, PolicyPeriodEnum, Project } from 'waldur-js-client';

export interface CostPolicyFormData {
  limit_cost: number;
  project_credit?: number;
  scope: Array<
    Pick<Project | Customer, 'name' | 'url' | 'billing_price_estimate'>
  >;
  actions: { value; label };
  period: PolicyPeriodEnum;
  resource?: { uuid: string; name: string } | null;
  use_credit?: boolean;
  options?: {
    notify_external_user?: string;
  };
}

export type CostPolicyType = 'project' | 'organization';

/** A project as the policy form's project field holds it. */
export type CostPolicyProject = Pick<
  Project,
  'name' | 'uuid' | 'url' | 'billing_price_estimate' | 'project_credit'
>;
