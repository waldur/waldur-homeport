import {
  BudgetEnforcementEnum,
  NestedRound,
  OnDepletedEnum,
  PlannedOutcomeEnum,
} from 'waldur-js-client';

import { formatComponentUnit } from 'waldur-proposals';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { translate } from '@/i18n';

/** The table of the call's resource pools, a component by round matrix. */
export const RESOURCE_POOLS_TABLE = 'CallResourcePools';

/** The call's pool usage as a query, for whatever reads it outside the
 * pools matrix. Without a call, every call's. */
export const callResourcePoolUsageKey = (callUuid?: string) =>
  callUuid ? ['callResourcePoolUsage', callUuid] : ['callResourcePoolUsage'];

export const proposalBudgetKey = (proposalUuid?: string) =>
  proposalUuid ? ['ProposalBudget', proposalUuid] : ['ProposalBudget'];

/**
 * What a change to a pool or to an award makes stale: the call's pools
 * matrix, the pools summary of the calls list and the proposals' budget
 * panels.
 */
export const BUDGET_QUERIES = [
  { queryKey: ['table', RESOURCE_POOLS_TABLE] },
  { queryKey: callResourcePoolUsageKey() },
  { queryKey: proposalBudgetKey() },
];

export const getBudgetEnforcementOptions = (): {
  value: BudgetEnforcementEnum;
  label: string;
}[] => [
  {
    value: 'soft',
    label: translate('Soft: approving past the budget needs an override'),
  },
  {
    value: 'hard',
    label: translate('Hard: an award past the budget is refused'),
  },
];

export const getOnDepletedOptions = (): {
  value: OnDepletedEnum;
  label: string;
}[] => [
  { value: 'decline', label: translate('Decline it') },
  { value: 'leave', label: translate('Leave it to decide by hand') },
];

export const getPlannedOutcomeLabel = (outcome: PlannedOutcomeEnum) =>
  ({
    approved: translate('Approve'),
    declined: translate('Decline'),
    left: translate('Leave undecided'),
    skipped: translate('Skip'),
  })[outcome] ?? outcome;

// What a call lets a request ask for, shared with the micro-apps.
export { formatComponentAmount as formatAmount } from 'waldur-proposals';

/** How a component is counted: its unit, per month or quarter where so. */
// Shared with the micro-apps (waldur-proposals).
export { formatComponentUnit };

/** An amount, or "Unlimited" for a total that is not set. */
export const formatBudgetAmount = (value: number | null | undefined) =>
  value === null || value === undefined
    ? translate('Unlimited')
    : value.toLocaleString();

/**
 * A round's proposals are allocated in submission order once its cut-off
 * has passed, until the round is completed.
 */
export const canAllocateInSubmissionOrder = (
  round: Pick<NestedRound, 'status' | 'lifecycle_state'>,
) => round.status === 'ended' && round.lifecycle_state !== 'closed';

/**
 * The refusal to allocate while proposals of the round have not reached the
 * allocation decision, with how many; null for any other error.
 */
export const getWaitingRefusal = (
  error: any,
): { count: number; detail: string } | null => {
  const status = error?.status ?? error?.response?.status;
  if (status !== 400) return null;
  const body = getErrorBody(error) as
    { waiting_count?: number; detail?: string } | undefined;
  if (typeof body?.waiting_count !== 'number') return null;
  return { count: body.waiting_count, detail: body.detail ?? '' };
};
