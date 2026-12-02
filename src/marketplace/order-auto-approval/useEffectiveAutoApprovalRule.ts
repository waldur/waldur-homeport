import { useQuery } from '@tanstack/react-query';
import {
  CustomerOrderAutoApproval,
  ProjectOrderAutoApproval,
  marketplaceCustomerOrderAutoApprovalsList,
  marketplaceProjectOrderAutoApprovalsList,
} from 'waldur-js-client';

import { SHORT_STALE_TIME } from '@/core/constants';

export const projectRuleQueryKey = (projectUuid?: string) => [
  'ProjectOrderAutoApproval',
  projectUuid,
];

export const customerRuleQueryKey = (customerUuid?: string) => [
  'CustomerOrderAutoApproval',
  customerUuid,
];

const fetchProjectRule = (projectUuid: string) =>
  marketplaceProjectOrderAutoApprovalsList({
    query: { project_uuid: projectUuid },
  }).then((response) => response.data?.[0] ?? null);

const fetchCustomerRule = (customerUuid: string) =>
  marketplaceCustomerOrderAutoApprovalsList({
    query: { customer_uuid: customerUuid },
  }).then((response) => response.data?.[0] ?? null);

export const useProjectRule = (projectUuid?: string) =>
  useQuery({
    queryKey: projectRuleQueryKey(projectUuid),
    queryFn: () => fetchProjectRule(projectUuid),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
    enabled: !!projectUuid,
  });

export const useCustomerRule = (customerUuid?: string) =>
  useQuery({
    queryKey: customerRuleQueryKey(customerUuid),
    queryFn: () => fetchCustomerRule(customerUuid),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
    enabled: !!customerUuid,
  });

type AutoApprovalScope = 'project' | 'customer';

export interface EffectiveAutoApprovalRule {
  /** The enabled rule that decides, or null when orders are not auto-approved. */
  rule: ProjectOrderAutoApproval | CustomerOrderAutoApproval | null;
  scope: AutoApprovalScope | null;
  isLoading: boolean;
}

/**
 * The auto-approval rule in effect for a project's orders, as the backend
 * resolves it (marketplace.order_approval.effective_rule): the project's own
 * rule, enabled or not, replaces the organization's — a disabled project rule
 * turns auto-approval off — and only a project without a rule falls back to
 * the organization's enabled rule.
 */
export const useEffectiveAutoApprovalRule = (
  projectUuid?: string,
  customerUuid?: string,
): EffectiveAutoApprovalRule => {
  const project = useProjectRule(projectUuid);
  // The organization's rule only matters for a project without one.
  const customer = useCustomerRule(
    project.isSuccess && !project.data ? customerUuid : undefined,
  );

  if (project.isLoading || customer.isLoading) {
    return { rule: null, scope: null, isLoading: true };
  }
  if (project.data) {
    return project.data.enabled === false
      ? { rule: null, scope: null, isLoading: false }
      : { rule: project.data, scope: 'project', isLoading: false };
  }
  if (customer.data && customer.data.enabled !== false) {
    return { rule: customer.data, scope: 'customer', isLoading: false };
  }
  return { rule: null, scope: null, isLoading: false };
};
