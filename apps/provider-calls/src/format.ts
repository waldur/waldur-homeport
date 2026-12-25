import { translate } from 'waldur-i18n-runtime';
import {
  ProposalStates,
  RequestedOfferingStates,
  ResourceState,
  StepContributionStatus,
} from 'waldur-js-client';
import { BadgeVariant } from 'waldur-ui';

export const DASH = '—';

export const requestStateBadge = (
  state: RequestedOfferingStates,
): { label: string; variant: BadgeVariant } =>
  ({
    requested: { label: translate('Waiting for you'), variant: 'warning' },
    accepted: { label: translate('Accepted'), variant: 'success' },
    canceled: { label: translate('Declined'), variant: 'neutral' },
  })[state] as { label: string; variant: BadgeVariant };

export const resourceStateBadge = (
  state: ResourceState,
): { label: string; variant: BadgeVariant } =>
  ({
    Creating: { label: translate('Creating'), variant: 'blue' },
    OK: { label: translate('OK'), variant: 'success' },
    Erred: { label: translate('Erred'), variant: 'danger' },
    Updating: { label: translate('Updating'), variant: 'blue' },
    Terminating: { label: translate('Terminating'), variant: 'neutral' },
    Terminated: { label: translate('Terminated'), variant: 'neutral' },
  })[state] as { label: string; variant: BadgeVariant };

export const slotStatusBadge = (
  status: StepContributionStatus,
): { label: string; variant: BadgeVariant } =>
  ({
    pending: { label: translate('Not started'), variant: 'warning' },
    accepted: { label: translate('Taken over'), variant: 'blue' },
    submitted: { label: translate('Submitted'), variant: 'success' },
    declined: { label: translate('Declined'), variant: 'neutral' },
    withdrawn: { label: translate('Withdrawn'), variant: 'neutral' },
    expired: { label: translate('Expired'), variant: 'danger' },
  })[status] as { label: string; variant: BadgeVariant };

export const proposalStateBadge = (
  state: ProposalStates,
): { label: string; variant: BadgeVariant } =>
  ({
    draft: { label: translate('Draft'), variant: 'neutral' },
    submitted: { label: translate('Submitted'), variant: 'blue' },
    in_review: { label: translate('In review'), variant: 'warning' },
    accepted: { label: translate('Accepted'), variant: 'success' },
    rejected: { label: translate('Rejected'), variant: 'danger' },
    canceled: { label: translate('Canceled'), variant: 'neutral' },
  })[state] as { label: string; variant: BadgeVariant };
