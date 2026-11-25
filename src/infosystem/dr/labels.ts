import { BadgeVariant } from 'waldur-ui';

import { translate } from '@/i18n';

export const DR_QUERY_KEY = 'InfosystemDR';

/** The states in which an operation can still change. */
export const ACTIVE_STATES = ['PENDING', 'RUNNING', 'WAITING_INPUT'];

export const SUPPORT_VARIANTS: Record<string, BadgeVariant> = {
  faithful: 'success',
  degraded: 'warning',
  dropped: 'neutral',
  unsupported: 'danger',
  unknown: 'neutral',
};

export const STATE_VARIANTS: Record<string, BadgeVariant> = {
  PENDING: 'neutral',
  RUNNING: 'info',
  WAITING_INPUT: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  ABORTED: 'neutral',
};

export const getSupportLabel = (support: string) =>
  ({
    faithful: translate('Faithful'),
    degraded: translate('Degraded'),
    dropped: translate('Dropped'),
    unsupported: translate('Unsupported'),
    unknown: translate('Unknown'),
  })[support] ?? support;

export const getStateLabel = (state: string) =>
  ({
    PENDING: translate('Pending'),
    RUNNING: translate('Running'),
    WAITING_INPUT: translate('Waiting for input'),
    COMPLETED: translate('Completed'),
    FAILED: translate('Failed'),
    ABORTED: translate('Aborted'),
  })[state] ?? state;

export const getOperationLabel = (operation: string) =>
  ({
    backup: translate('Backup'),
    validate: translate('Validation'),
    recover: translate('Recover'),
    prune: translate('Prune'),
    abort: translate('Abort'),
  })[operation] ?? operation;

/** The operation as the subject of a sentence: "The recovery failed." */
export const getOperationSubject = (operation: string) =>
  ({
    backup: translate('The backup'),
    validate: translate('The validation'),
    recover: translate('The recovery'),
    prune: translate('The prune'),
    abort: translate('The abort'),
  })[operation] ?? operation;

export const getExecutorLabel = (executor: string) =>
  ({
    builtin: translate('Built-in'),
    agent: translate('Agent'),
  })[executor] ?? executor;

export const getConsistencyLabel = (consistency: string) =>
  ({
    crash: translate('Crash-consistent: snapshots while running'),
    quiesced: translate('Quiesced: power the VMs off for the snapshots'),
  })[consistency] ?? consistency;
