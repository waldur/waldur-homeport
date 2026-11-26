import { BadgeVariant } from 'waldur-ui';

import { translate } from '@/i18n';

export const DR_QUERY_KEY = 'InfosystemDR';

/** The states in which an operation can still change. */
export const ACTIVE_STATES = ['PENDING', 'RUNNING', 'WAITING_INPUT'];

export const STATE_VARIANTS: Record<string, BadgeVariant> = {
  PENDING: 'neutral',
  RUNNING: 'info',
  WAITING_INPUT: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  ABORTED: 'neutral',
};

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
    validate: translate('DR validation'),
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

/**
 * A stage of an operation, as the DR service reports it (`snapshot`,
 * `upload`, …) or as the plan groups its steps (`transfer`, `boot`, …).
 * An id the portal does not know yet shows as it is.
 */
export const getStageLabel = (stage: string) =>
  ({
    snapshot: translate('Snapshot'),
    'artifact-capture': translate('Artifact capture'),
    upload: translate('Upload'),
    restore: translate('Restore'),
    verify: translate('Verify'),
    cleanup: translate('Cleanup'),
    freeze: translate('Freeze'),
    capture: translate('Capture'),
    transfer: translate('Transfer'),
    boot: translate('Boot'),
    checks: translate('Checks'),
    switchover: translate('Switchover'),
    handover: translate('Handover'),
    teardown: translate('Teardown'),
    decommission: translate('Decommission'),
  })[stage] ?? stage;

/** How a package was captured: a full copy, or one built from increments. */
export const getCaptureModeLabel = (mode: string) =>
  ({
    full: translate('Full'),
    incremental: translate('Incremental'),
    'synthetic-full': translate('Synthetic full'),
  })[mode] ?? mode;

/** A type of check, as a person picks it for the policy. */
export const getCheckTypeLabel = (type: string) =>
  ({
    tcp: translate('TCP connection'),
    http: translate('HTTP request'),
    'vm-running': translate('VM running'),
    'guest-agent': translate('Guest agent'),
    'k8s-workload-ready': translate('Kubernetes workload ready'),
    script: translate('Script'),
    checksum: translate('Checksum'),
    'manifest-schema': translate('Manifest schema'),
  })[type] ?? type;

/**
 * A check of a validation run as a finding: "VM is running", where the
 * check's type names what it checks.
 */
const getCheckResultLabel = (type: string) =>
  ({
    'manifest-schema': translate('Manifest matches the schema'),
    checksum: translate('Checksums'),
    'vm-running': translate('VM is running'),
    'guest-agent': translate('Guest agent answers'),
  })[type] ?? getCheckTypeLabel(type);

/**
 * A check's name as a validation reports it, `<type> [<subject>]` or
 * `<type> <from> -> <target>`: the type in words, then what it checks as
 * it is, so `tcp is-app-1 -> is-db-1:5432` reads "TCP connection
 * is-app-1 -> is-db-1:5432".
 */
export const describeCheckName = (name: string) => {
  const [type, ...subject] = name.split(' ');
  return [getCheckResultLabel(type), ...subject].join(' ');
};
