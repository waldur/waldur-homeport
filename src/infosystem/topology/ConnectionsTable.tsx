import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useEffect, useMemo } from 'react';
import {
  Component,
  Dependency,
  InfosystemEnvironment,
  infosystemDependenciesDestroy,
  infosystemDependenciesPartialUpdate,
} from 'waldur-js-client';

import { Badge, BaseButton } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { EditAction } from '@/form/EditAction';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { useNotify } from '@/store/notify';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { exportDependencyRow, getDependencyExportFields } from '../exports';

import {
  ConnectionEvidence,
  detailOf,
  formatVia,
  isWeak,
  WeakBadge,
} from './detection';
import { getCriticalityLabel, getTypeLabel } from './labels';
import { describeDependency, getCycleMessage } from './queries';

const DependencyDialog = lazyComponent(() =>
  import('./DependencyDialog').then((module) => ({
    default: module.DependencyDialog,
  })),
);

interface RowProps {
  row: Dependency;
  refetch(): void;
  components: Component[];
  /** Edit in place rather than in a dialog of its own. */
  onEdit?(row: Dependency): void;
}

/** Confirms or dismisses a suggested connection. */
const useReview = (dependency: Dependency, refetch: () => void) => {
  const { showError, showErrorResponse } = useNotify();
  return useManagedMutation<unknown, unknown, boolean>({
    mutationFn: (confirm) =>
      infosystemDependenciesPartialUpdate({
        path: { uuid: dependency.uuid },
        body: confirm ? { confirmed: true } : { dismissed: true },
      }),
    refetch,
    closeModal: false,
    onError: (error) => {
      const cycle = getCycleMessage(error);
      if (cycle) showError(cycle);
      else
        showErrorResponse(error, translate('Unable to update the connection.'));
    },
  });
};

const ReviewButtons: FC<{ row: Dependency; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const review = useReview(row, refetch);
  return (
    <span className="inline-flex gap-1">
      <BaseButton
        variant="success"
        size="sm"
        iconNode={<CheckIcon weight="bold" />}
        label={translate('Confirm')}
        aria-label={translate('Confirm {connection}', {
          connection: describeDependency(row),
        })}
        disabled={review.isPending}
        disabledReason={translate('Saving…')}
        onClick={() => review.mutate(true)}
      />
      <BaseButton
        variant="tertiary"
        size="sm"
        iconNode={<XIcon weight="bold" />}
        label={translate('Dismiss')}
        aria-label={translate('Dismiss {connection}', {
          connection: describeDependency(row),
        })}
        disabled={review.isPending}
        disabledReason={translate('Saving…')}
        onClick={() => review.mutate(false)}
      />
    </span>
  );
};

const EditDependencyAction: FC<RowProps> = ({
  row,
  refetch,
  components,
  onEdit,
}) => {
  const { openDialog } = useModal();
  return (
    <EditAction
      action={() =>
        onEdit
          ? onEdit(row)
          : openDialog(DependencyDialog, {
              resolve: { components, dependency: row, refetch },
            })
      }
    />
  );
};

const DeleteDependencyAction: FC<RowProps> = ({ row, refetch }) => {
  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemDependenciesDestroy({ path: { uuid: row.uuid } }),
    successMessage: translate('The connection has been deleted.'),
    errorMessage: translate('Unable to delete the connection.'),
    refetch,
    // The list may be inside a dialog, which stays open.
    closeModal: false,
    confirmation: {
      title: translate('Confirmation'),
      body: translate(
        'Delete the connection {connection}? A detected one may be suggested again when connections are detected.',
        { connection: <strong>{describeDependency(row)}</strong> },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={() => mutation.mutate()}
      disabled={mutation.isPending}
    />
  );
};

/** When the security-group rules stopped admitting the connection; the
 * field is newer than the published SDK. */
const lostRuleSince = (row: Dependency): string | null =>
  (row as Dependency & { unbacked_since?: string | null }).unbacked_since ??
  null;

/** A connection the rules once admitted and admit no longer. */
const LostRuleBadge: FC<{ row: Dependency }> = ({ row }) => {
  const since = lostRuleSince(row);
  return since ? (
    <Badge
      variant="danger"
      tooltip={translate(
        'No security-group rule has admitted this connection since {date}.',
        { date: formatDateTime(since) },
      )}
    >
      {translate('No rule admits it')}
    </Badge>
  ) : null;
};

const StatusCell: FC<{
  row: Dependency;
  canManage: boolean;
  refetch(): void;
}> = ({ row, canManage, refetch }) =>
  row.confirmed ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant="success">{translate('Confirmed')}</Badge>
      <LostRuleBadge row={row} />
      {isWeak(detailOf(row)) && <WeakBadge reason={detailOf(row)?.reason} />}
    </span>
  ) : (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant="warning">{translate('Suggestion')}</Badge>
      <LostRuleBadge row={row} />
      {isWeak(detailOf(row)) && <WeakBadge reason={detailOf(row)?.reason} />}
      {canManage && <ReviewButtons row={row} refetch={refetch} />}
    </span>
  );

export const ConnectionsTable: FC<{
  infosystem: InfosystemEnvironment;
  rows: Dependency[];
  components: Component[];
  canManage: boolean;
  refetch(): void;
  /** Tells the table apart from another of the same infosystem. */
  tableId?: string;
  onEdit?(row: Dependency): void;
  /** In place of the button that adds a connection in a dialog. */
  tableActions?: ReactNode;
}> = ({
  infosystem,
  rows,
  components,
  canManage,
  refetch,
  tableId = '',
  onEdit,
  tableActions,
}) => {
  const tableProps = useTable({
    table: `InfosystemDependencies-${infosystem.uuid}${tableId}`,
    fetchData: createClientPaginatedFetcher(rows),
    exportFields: getDependencyExportFields,
    exportRow: exportDependencyRow,
  });
  // The fetcher closes over the rows: fetch again when they change.
  useEffect(() => {
    tableProps.fetch();
  }, [rows]);

  const columns = useMemo<Column<Dependency>[]>(
    () => [
      {
        title: translate('Source'),
        render: ({ row }) => row.from_component_name,
      },
      {
        title: translate('Target'),
        render: ({ row }) => row.to_component_name,
      },
      {
        title: translate('Port'),
        render: ({ row }) => {
          const via = formatVia(detailOf(row)?.via);
          return (
            <span className="inline-flex flex-col">
              {renderFieldOrDash(
                row.port
                  ? [row.port, row.protocol].filter(Boolean).join('/')
                  : null,
              )}
              {via && <span className="text-xs text-tertiary">{via}</span>}
            </span>
          );
        },
      },
      {
        title: translate('Type'),
        render: ({ row }) => getTypeLabel(row.type || 'depends_on'),
      },
      {
        title: translate('Criticality'),
        render: ({ row }) => getCriticalityLabel(row.criticality || 'hard'),
      },
      {
        title: translate('Status'),
        render: ({ row }) => (
          <StatusCell row={row} canManage={canManage} refetch={refetch} />
        ),
      },
    ],
    [canManage, refetch],
  );

  return (
    <Table<Dependency>
      {...tableProps}
      columns={columns}
      enableExport
      verboseName={translate('connections')}
      hideTitle
      hasPagination={false}
      // Rows already in memory: asking again finds nothing new.
      placeholderHasRetry={false}
      expandableRow={({ row }) => (
        <div className="p-4">
          {Array.isArray(detailOf(row)?.rules) || detailOf(row)?.via ? (
            <ConnectionEvidence detail={detailOf(row)} />
          ) : (
            <p className="mb-0 text-sm text-tertiary">
              {translate('Added by hand: no rule is recorded for it.')}
            </p>
          )}
        </div>
      )}
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown
                row={row}
                refetch={refetch}
                data={{ components, onEdit }}
                actions={[EditDependencyAction, DeleteDependencyAction]}
              />
            )
          : undefined
      }
      tableActions={
        !canManage ? undefined : tableActions ? (
          tableActions
        ) : (
          <CreateModalButton
            dialog={DependencyDialog}
            resolve={{ components, refetch }}
            size="md"
            title={translate('Add connection')}
          />
        )
      }
    />
  );
};
