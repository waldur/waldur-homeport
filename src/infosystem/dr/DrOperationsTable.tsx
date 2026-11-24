import { ArchiveIcon, StopCircleIcon } from '@phosphor-icons/react';
import { FC, useEffect, useMemo, useRef } from 'react';
import {
  DrOperation,
  Infosystem,
  infosystemDrOperationsAbort,
  infosystemDrOperationsList,
  infosystemsDrOperation,
} from 'waldur-js-client';

import { Badge, BaseButton, Progress } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { formatJsxTemplate, translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  ACTIVE_STATES,
  DR_QUERY_KEY,
  getExecutorLabel,
  getOperationLabel,
  getStateLabel,
  STATE_VARIANTS,
} from './labels';

/** How often a table with an operation still going asks again. */
const POLL_INTERVAL = 10000;

const isActive = (row: DrOperation) => ACTIVE_STATES.includes(row.state);

const AbortAction: FC<{ row: DrOperation; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const abort = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => infosystemDrOperationsAbort({ path: { uuid: row.uuid } }),
    successMessage: translate('The operation has been asked to stop.'),
    errorMessage: translate('Unable to abort the operation.'),
    refetch,
    closeModal: false,
    confirmation: {
      title: translate('Abort operation'),
      body: translate(
        'Stop the {operation} started {created}? A running one stops at its next step.',
        {
          operation: <strong>{getOperationLabel(row.operation)}</strong>,
          created: formatDateTime(row.created),
        },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <ActionItem
      title={translate('Abort')}
      iconNode={<StopCircleIcon weight="bold" />}
      className="text-danger"
      action={() => abort.mutate()}
      disabled={abort.isPending}
    />
  );
};

const getColumns = (): Column<DrOperation>[] => [
  {
    title: translate('Operation'),
    render: ({ row }) => getOperationLabel(row.operation),
  },
  {
    title: translate('State'),
    render: ({ row }) => (
      <Badge variant={STATE_VARIANTS[row.state] || 'neutral'}>
        {getStateLabel(row.state)}
      </Badge>
    ),
  },
  {
    title: translate('Stage'),
    render: ({ row }) => renderFieldOrDash(row.stage),
  },
  {
    title: translate('Progress'),
    className: 'min-w-40',
    render: ({ row }) => (
      <span className="flex items-center gap-2">
        <Progress
          className="flex-1"
          value={row.progress_percent}
          label={translate('Progress')}
          variant={row.state === 'FAILED' ? 'danger' : 'primary'}
        />
        <span className="text-sm tabular-nums">{row.progress_percent}%</span>
      </span>
    ),
  },
  {
    title: translate('Executor'),
    render: ({ row }) => getExecutorLabel(row.executor),
  },
  {
    title: translate('Started by'),
    render: ({ row }) => renderFieldOrDash(row.requested_by_name),
  },
  {
    title: translate('Created'),
    render: ({ row }) => formatDateTime(row.created),
  },
  {
    title: translate('Finished'),
    render: ({ row }) =>
      row.finished_at
        ? formatDateTime(row.finished_at)
        : renderFieldOrDash(null),
  },
];

/**
 * The DR operations of the infosystem, newest first, followed while one is
 * still going. A manager starts a backup from the toolbar and aborts an
 * operation that has not ended.
 */
export const DrOperationsTable: FC<{
  infosystem: Infosystem;
  canManage: boolean;
  /** Why a backup cannot be started now, beside a running operation. */
  backupBlocker?: string;
}> = ({ infosystem, canManage, backupBlocker }) => {
  const filter = useMemo(
    () => ({ infosystem_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemDrOperations-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemDrOperationsList),
    filter,
  });

  // useTable has no polling of its own: refresh while an operation can
  // still change.
  const active = (tableProps.rows as DrOperation[]).some(isActive);
  const fetchRef = useRef(tableProps.fetch);
  fetchRef.current = tableProps.fetch;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => fetchRef.current(true), POLL_INTERVAL);
    return () => clearInterval(timer);
  }, [active]);

  const backup = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemsDrOperation({
        path: { uuid: infosystem.uuid },
        body: { operation: 'backup' },
      }),
    successMessage: translate('The backup has been started.'),
    errorMessage: translate('Unable to start the backup.'),
    closeModal: false,
    refetch: () => tableProps.fetch(true),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });
  const backupReason = active
    ? translate('An operation is still going: wait for it, or abort it.')
    : backupBlocker;

  const columns = useMemo(getColumns, []);
  return (
    <Table<DrOperation>
      {...tableProps}
      columns={columns}
      title={translate('Operations')}
      verboseName={translate('DR operations')}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No DR operation yet: a backup starts the first one.',
      )}
      rowActions={
        canManage
          ? ({ row }) =>
              isActive(row) ? (
                <ActionsDropdown
                  row={row}
                  refetch={() => tableProps.fetch(true)}
                  actions={[AbortAction]}
                />
              ) : null
          : undefined
      }
      tableActions={
        canManage ? (
          <BaseButton
            variant="primary"
            label={translate('Back up now')}
            iconNode={<ArchiveIcon weight="bold" />}
            onClick={() => backup.mutate()}
            pending={backup.isPending}
            disabled={Boolean(backupReason)}
            disabledReason={backupReason}
          />
        ) : undefined
      }
    />
  );
};
