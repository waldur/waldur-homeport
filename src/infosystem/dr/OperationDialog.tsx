import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { DrOperation, infosystemDrOperationsRetrieve } from 'waldur-js-client';

import { AlertItem, PropertyItem, PropertyList } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { propVal } from '@/property/propertyFields';

import { normalizeUuid } from '../create/model';

import { FailureLine } from './events';
import { useGates } from './gates';
import {
  DR_QUERY_KEY,
  getOperationLabel,
  getOperationSubject,
  getStateLabel,
} from './labels';
import { isActive, OperationDetails, POLL_INTERVAL } from './progress';
import { usePackages } from './queries';
import {
  actorsOf,
  ApproverShortage,
  GateCard,
  RunSteps,
  useApprovers,
} from './recovery';
import {
  summarizeRun,
  useValidationRuns,
  ValidationRunDetails,
  VerdictBadge,
} from './validation';

/** One operation, asked about again while it is still going. */
const useOperation = (uuid: string, initial?: DrOperation) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'operation', uuid],
    queryFn: () =>
      infosystemDrOperationsRetrieve({ path: { uuid } }).then(
        (response) => response.data,
      ),
    initialData: initial,
    refetchInterval: (query) =>
      query.state.data && isActive(query.state.data) ? POLL_INTERVAL : false,
  });

const Section: FC<{ title: string; testId: string; children }> = ({
  title,
  testId,
  children,
}) => (
  <section className="flex flex-col gap-3" data-testid={testId}>
    <h3 className="mb-0 text-sm font-semibold text-primary">{title}</h3>
    {children}
  </section>
);

/** A recovery's steps as it ran, the gates it has still to reach among them. */
const RecoveryFlow: FC<{ op: DrOperation }> = ({ op }) => {
  const gates = useGates(op.environment);
  // Only a recovery still going stops at gates it has not reached yet.
  const planned = useMemo(
    () =>
      (gates.data || []).filter(
        (gate) =>
          (gate.operation ?? 'recover') === 'recover' &&
          gate.is_enabled !== false,
      ),
    [gates.data],
  );
  return <RunSteps op={op} gates={planned} />;
};

/** The gates the operation cleared, and the one it waits at, to act on. */
const GateRuns: FC<{ op: DrOperation }> = ({ op }) => {
  const active = isActive(op);
  const approvers = useApprovers(op.environment);
  const runs = op.gates || [];
  if (!runs.length) return null;
  const cleared = runs.filter((run) => run.state === 'cleared');
  const open = runs.find((run) => run.state !== 'cleared');
  return (
    <Section title={translate('Gates')} testId="dr-operation-gates">
      {cleared.map((run) => (
        <AlertItem
          key={run.uuid}
          variant="success"
          data-testid="recovery-cleared-gate"
          title={translate('{title} cleared at {time}', {
            title: run.title,
            time: run.cleared_at ? formatDateTime(run.cleared_at) : '',
          })}
          body={
            actorsOf(run).length
              ? translate('By {names}.', { names: actorsOf(run).join(', ') })
              : undefined
          }
        />
      ))}
      {/* Only an operation still going waits at a gate. */}
      {open && active && approvers.data && (
        <ApproverShortage op={op} run={open} approvers={approvers.data} />
      )}
      {open && active && <GateCard op={op} run={open} />}
    </Section>
  );
};

/** Why the operation failed or was stopped. */
const Failure: FC<{ op: DrOperation }> = ({ op }) => {
  if (op.state !== 'FAILED' && op.state !== 'ABORTED') return null;
  const subject = getOperationSubject(op.operation);
  const timedOut = (op.gates || []).find((run) => run.state === 'timed-out');
  return (
    <AlertItem
      variant={op.state === 'FAILED' ? 'error' : 'warning'}
      data-testid="recovery-failed"
      title={
        op.state === 'ABORTED'
          ? translate('{subject} was aborted.', { subject })
          : timedOut
            ? translate('{subject} failed: nobody cleared {title} in time.', {
                subject,
                title: timedOut.title,
              })
            : translate('{subject} failed.', { subject })
      }
      body={<FailureLine row={op} />}
    />
  );
};

/** A validation's run: its verdict, levels and signed report. */
const ValidationResult: FC<{ op: DrOperation }> = ({ op }) => {
  const runs = useValidationRuns(op.environment);
  const run = (runs.data || []).find(
    (item) => normalizeUuid(item.operation) === normalizeUuid(op.uuid),
  );
  return (
    <Section
      title={translate('Validation run')}
      testId="dr-operation-validation"
    >
      {runs.isLoading ? (
        <LoadingSpinner />
      ) : run ? (
        <>
          <p className="mb-0 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-primary">
              {translate('Run #{number}', { number: run.number })}
            </span>
            <VerdictBadge verdict={run.verdict} />
            <span className="text-tertiary">{summarizeRun(run)}</span>
          </p>
          <ValidationRunDetails row={run} />
        </>
      ) : (
        <p className="mb-0 text-sm text-tertiary">
          {isActive(op)
            ? translate('The levels appear once the run reports them.')
            : translate('No run was recorded for this validation.')}
        </p>
      )}
    </Section>
  );
};

/** The package a backup stored. */
const BackupPackage: FC<{ op: DrOperation }> = ({ op }) => {
  const { closeDialog } = useModal();
  const packages = usePackages(op.environment);
  const item = (packages.data || []).find(
    (row) =>
      row.operation && normalizeUuid(row.operation) === normalizeUuid(op.uuid),
  );
  return (
    <Section title={translate('Package')} testId="dr-operation-package">
      {packages.isLoading ? (
        <LoadingSpinner />
      ) : item ? (
        <PropertyList variant="summary">
          <PropertyItem
            label={translate('Revision')}
            value={
              <Link
                state="infosystem.dr"
                params={{ infosystem_uuid: op.environment, tab: 'packages' }}
                onClick={() => closeDialog()}
                role="link"
              >
                {item.revision}
              </Link>
            }
          />
          <PropertyItem
            label={translate('Size')}
            value={propVal.fileSize(item.size_bytes)}
          />
          <PropertyItem label={translate('Store')} value={item.store_name} />
        </PropertyList>
      ) : (
        <p className="mb-0 text-sm text-tertiary">
          {isActive(op)
            ? translate('The package is stored when the backup completes.')
            : translate('No package was stored by this backup.')}
        </p>
      )}
    </Section>
  );
};

/** "Recover · Waiting for input · requested by Rita at 25 Nov, 03:50" */
const getTitle = (op: DrOperation) =>
  [
    getOperationLabel(op.operation),
    getStateLabel(op.state),
    translate('requested by {name} at {time}', {
      name: op.requested_by_name || translate('unknown'),
      time: formatDateTime(op.created),
    }),
  ].join(' · ');

/**
 * One DR operation of any kind, followed while it is going: its flow and
 * progress, the gate it waits at with the buttons to clear it, why it
 * failed, and what it produced (a validation's run, a backup's package).
 */
export const OperationDialog: FC<{
  resolve: { operationUuid: string; operation?: DrOperation };
}> = ({ resolve: { operationUuid, operation } }) => {
  const query = useOperation(operationUuid, operation);
  const op = query.data;
  return (
    <ModalDialog
      title={op ? getTitle(op) : translate('Operation')}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      {query.isLoading ? (
        <LoadingSpinner />
      ) : !op ? (
        <LoadingErred loadData={query.refetch} />
      ) : (
        <div
          className="flex flex-col gap-6"
          data-testid="dr-operation-dialog"
          data-operation={op.operation}
        >
          {op.operation === 'recover' && <RecoveryFlow op={op} />}
          <OperationDetails row={op} />
          <GateRuns op={op} />
          <Failure op={op} />
          {op.operation === 'validate' && <ValidationResult op={op} />}
          {op.operation === 'backup' && <BackupPackage op={op} />}
        </div>
      )}
    </ModalDialog>
  );
};
