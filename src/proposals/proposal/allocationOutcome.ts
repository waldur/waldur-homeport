import { translate } from '@/i18n';
import { AwardComparisonRow } from '@/proposals/awardedResources';

/**
 * How the order behind an allocated item went. Read defensively: older
 * backends do not send these fields, and the outcome then falls back to what
 * the resource link alone can say.
 */
export interface AllocationOrderInfo {
  order_state?: string | null;
  order_rejection_comment?: string | null;
}

/**
 * Why a line of the outcome has, or has not yet, a working resource.
 *
 * Allocation provisions every awarded item on an offering the provider has
 * accepted, creating the resource and its order together. So a line without a
 * resource was either not awarded or awarded on an offering the call can no
 * longer provision; a line with one is as far along as its order.
 */
export type OutcomeStatus =
  | 'allocated'
  | 'awaiting-approval'
  | 'awaiting-provider'
  | 'awaiting-start'
  | 'provisioning'
  | 'refused'
  | 'failed'
  | 'canceled'
  | 'not-awarded'
  | 'declined'
  | 'offering-not-accepted'
  | 'unknown';

export interface OutcomeStatusInput {
  resource: string | null;
  change?: AwardComparisonRow['change'];
  offeringState?: string | null;
  orderState?: string | null;
  /** The applicant declined the awarded item while accepting the award, so
   * nothing was provisioned for it. */
  declined?: boolean;
}

const ORDER_STATUS: Record<string, OutcomeStatus> = {
  done: 'allocated',
  'pending-consumer': 'awaiting-approval',
  'pending-provider': 'awaiting-provider',
  'pending-project': 'awaiting-start',
  'pending-start-date': 'awaiting-start',
  executing: 'provisioning',
  rejected: 'refused',
  erred: 'failed',
  canceled: 'canceled',
};

export const outcomeStatus = ({
  resource,
  change,
  offeringState,
  orderState,
  declined,
}: OutcomeStatusInput): OutcomeStatus => {
  if (change === 'removed') {
    return 'not-awarded';
  }
  if (declined) {
    return 'declined';
  }
  if (orderState && ORDER_STATUS[orderState]) {
    return ORDER_STATUS[orderState];
  }
  if (resource) {
    // A resource whose order the backend does not report: the link and the
    // resource's own state say the rest.
    return 'allocated';
  }
  if (offeringState && offeringState !== 'accepted') {
    return 'offering-not-accepted';
  }
  return 'unknown';
};

export const outcomeStatusLabel = (status: OutcomeStatus) =>
  ({
    allocated: translate('Allocated'),
    'awaiting-approval': translate('Awaiting approval'),
    'awaiting-provider': translate('Awaiting the provider'),
    'awaiting-start': translate('Waiting for the project to start'),
    provisioning: translate('Being provisioned'),
    refused: translate('Refused by the provider'),
    failed: translate('Provisioning failed'),
    canceled: translate('Canceled'),
    'not-awarded': translate('Not awarded'),
    declined: translate('Declined by applicant'),
    'offering-not-accepted': translate('Offering not accepted for this call'),
    unknown: translate('Unknown'),
  })[status];

export const OUTCOME_STATUS_VARIANTS: Record<
  OutcomeStatus,
  'success' | 'info' | 'warning' | 'danger' | 'neutral'
> = {
  allocated: 'success',
  'awaiting-approval': 'info',
  'awaiting-provider': 'info',
  'awaiting-start': 'info',
  provisioning: 'info',
  refused: 'danger',
  failed: 'danger',
  canceled: 'neutral',
  'not-awarded': 'neutral',
  declined: 'neutral',
  'offering-not-accepted': 'warning',
  unknown: 'neutral',
};

/** Ordered and on its way: not allocated yet, but nothing went wrong. */
const WAITING_STATUSES = [
  'awaiting-approval',
  'awaiting-provider',
  'awaiting-start',
  'provisioning',
] as const;

type WaitingStatus = (typeof WAITING_STATUSES)[number];

const isWaiting = (status: OutcomeStatus): status is WaitingStatus =>
  (WAITING_STATUSES as readonly OutcomeStatus[]).includes(status);

const waitingCountLabel = (status: WaitingStatus, count: number) =>
  ({
    'awaiting-approval': translate('{count} awaiting approval', { count }),
    'awaiting-provider': translate('{count} awaiting the provider', { count }),
    'awaiting-start': translate('{count} waiting for the project to start', {
      count,
    }),
    provisioning: translate('{count} being provisioned', { count }),
  })[status];

/** "1 allocated, 2 awaiting the provider" */
const progressBreakdown = (allocated: number, waiting: WaitingStatus[]) =>
  [
    allocated ? translate('{count} allocated', { count: allocated }) : null,
    ...WAITING_STATUSES.map((status) => {
      const count = waiting.filter((s) => s === status).length;
      return count ? waitingCountLabel(status, count) : null;
    }),
  ]
    .filter(Boolean)
    .join(', ');

/**
 * Nothing when every request was allocated. An order still waiting for the
 * provider, an approval or the project's start is not a failure, so those are
 * listed as ordered: "3 requests ordered: 3 awaiting the provider." Only what
 * could not be allocated is counted against the total: "1 of 3 requests could
 * not be allocated."
 *
 * Items the call manager added count too: they are part of what the proposal
 * was granted. Items the applicant declined, and requests the award dropped,
 * do not: nothing was to be allocated for them, and not awarding one is a
 * decision, not a failure to allocate it.
 */
export const allocationSummary = (statuses: OutcomeStatus[]) => {
  const counted = statuses.filter(
    (s) => s !== 'declined' && s !== 'not-awarded',
  );
  if (!counted.length) {
    return null;
  }
  const allocated = counted.filter((s) => s === 'allocated').length;
  if (allocated === counted.length) {
    return null;
  }
  const waiting = counted.filter(isWaiting);
  const failed = counted.length - allocated - waiting.length;
  const breakdown = progressBreakdown(allocated, waiting);
  if (!failed) {
    return counted.length === 1
      ? translate('1 request ordered: {breakdown}.', { breakdown })
      : translate('{total} requests ordered: {breakdown}.', {
          total: counted.length,
          breakdown,
        });
  }
  const notAllocated =
    counted.length === 1
      ? translate('The request could not be allocated.')
      : translate('{failed} of {total} requests could not be allocated.', {
          failed,
          total: counted.length,
        });
  return waiting.length
    ? `${notAllocated} ${translate('The rest: {breakdown}.', { breakdown })}`
    : notAllocated;
};
