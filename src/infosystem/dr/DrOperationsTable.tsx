import {
  InfoIcon,
  ListBulletsIcon,
  StopCircleIcon,
} from '@phosphor-icons/react';
import { FC, useEffect, useMemo, useRef } from 'react';
import {
  DrOperation,
  Infosystem,
  infosystemDrOperationsAbort,
  infosystemDrOperationsList,
} from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { normalizeUuid } from '../create/model';
import { exportOperationRow, getOperationExportFields } from '../exports';

import { BackUpNowAction, useOpenOperation } from './actions';
import { DrEventsDialog, FailureLine } from './events';
import {
  getExecutorLabel,
  getOperationLabel,
  getStageLabel,
  getStateLabel,
  STATE_VARIANTS,
} from './labels';
import {
  EtaCell,
  formatSeconds,
  isActive,
  OperationDetails,
  POLL_INTERVAL,
  ProgressCell,
} from './progress';
import { useValidationRuns } from './validation';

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
      tooltip={abort.isPending ? translate('Aborting…') : undefined}
    />
  );
};

/** The operation's details: its flow, gates, failure and what it produced. */
const DetailsAction: FC<{ row: DrOperation }> = ({ row }) => {
  const openOperation = useOpenOperation();
  return (
    <ActionItem
      title={translate('Details')}
      iconNode={<InfoIcon weight="bold" />}
      action={() => openOperation(row)}
    />
  );
};

/** The events of the operation, in a dialog like the audit logs. */
const EventsAction: FC<{ row: DrOperation }> = ({ row }) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Events')}
      iconNode={<ListBulletsIcon weight="bold" />}
      action={() =>
        openDialog(DrEventsDialog, { resolve: { operation: row }, size: 'xl' })
      }
    />
  );
};

const getColumns = (
  runNumbers: Map<string, number>,
  infosystemUuid: string,
): Column<DrOperation>[] => [
  {
    title: translate('Operation'),
    render: ({ row }) => {
      const run = runNumbers.get(normalizeUuid(row.uuid));
      return (
        <span className="flex flex-col">
          {getOperationLabel(row.operation)}
          {run !== undefined && (
            <Link
              state="infosystem.dr"
              params={{ infosystem_uuid: infosystemUuid, tab: 'validations' }}
              className="text-xs"
            >
              {translate('Run #{number}', { number: run })}
            </Link>
          )}
        </span>
      );
    },
  },
  {
    title: translate('State'),
    render: ({ row }) => (
      <span className="flex flex-col items-start gap-1">
        <Badge variant={STATE_VARIANTS[row.state] || 'neutral'}>
          {getStateLabel(row.state)}
        </Badge>
        <FailureLine row={row} />
      </span>
    ),
  },
  {
    title: translate('Stage'),
    render: ({ row }) =>
      renderFieldOrDash(row.stage && getStageLabel(row.stage)),
  },
  {
    title: translate('Progress'),
    className: 'min-w-56',
    render: ProgressCell,
  },
  {
    title: translate('Elapsed'),
    render: ({ row }) =>
      renderFieldOrDash(formatSeconds(row.timing?.elapsed_seconds)),
  },
  {
    title: translate('Estimated end'),
    render: EtaCell,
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
 * still going; a validation links to its run. Whoever may request DR
 * operations aborts one that has not ended; backups and validations start
 * from the page's header.
 */
export const DrOperationsTable: FC<{
  infosystem: Infosystem;
  canManage: boolean;
}> = ({ infosystem, canManage }) => {
  const filter = useMemo(
    () => ({ infosystem_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemDrOperations-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemDrOperationsList),
    filter,
    exportFields: getOperationExportFields,
    exportRow: exportOperationRow,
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

  // A validation's run, by its operation, to link the row to it.
  const runs = useValidationRuns(infosystem.uuid);
  const runNumbers = useMemo(
    () =>
      new Map(
        (runs.data || []).map((run) => [
          normalizeUuid(run.operation),
          run.number,
        ]),
      ),
    [runs.data],
  );

  const columns = useMemo(
    () => getColumns(runNumbers, infosystem.uuid),
    [runNumbers, infosystem.uuid],
  );
  return (
    <Table<DrOperation>
      {...tableProps}
      columns={columns}
      enableExport
      title={translate('DR operations')}
      verboseName={translate('DR operations')}
      placeholderHasRetry={false}
      expandableRow={OperationDetails}
      emptyMessage={translate(
        'No DR operation yet: a backup starts the first one.',
      )}
      // As on the team tables: the actions, Export among them, in one
      // Actions menu; with none to start, Export stays its own button.
      dropdownActions={
        canManage ? <BackUpNowAction infosystem={infosystem} /> : undefined
      }
      showExportInDropdown={canManage}
      rowActions={({ row }) => (
        <ActionsDropdown
          row={row}
          refetch={() => tableProps.fetch(true)}
          actions={
            canManage && isActive(row)
              ? [DetailsAction, EventsAction, AbortAction]
              : [DetailsAction, EventsAction]
          }
        />
      )}
    />
  );
};
