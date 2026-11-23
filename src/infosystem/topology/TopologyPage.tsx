import {
  CheckIcon,
  FileSvgIcon,
  MagnifyingGlassIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useEffect, useMemo } from 'react';
import {
  Component,
  Dependency,
  Infosystem,
  infosystemDependenciesDestroy,
  infosystemDependenciesPartialUpdate,
  infosystemsDetectDependencies,
} from 'waldur-js-client';

import { Badge, BaseButton, Card, CardContent, EmptyState } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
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

import { useAllComponents } from '../estimate/EstimateParts';
import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { downloadTopologySvg } from './exportTopology';
import { foldVolumes } from './graph';
import { getCriticalityLabel, getTypeLabel } from './labels';
import {
  DEPENDENCIES_QUERY_KEY,
  describeDependency,
  getCycleMessage,
  toEdge,
  useDependencies,
} from './queries';
import { TopologyGraph } from './TopologyGraph';

const DependencyDialog = lazyComponent(() =>
  import('./DependencyDialog').then((module) => ({
    default: module.DependencyDialog,
  })),
);

interface RowProps {
  row: Dependency;
  refetch(): void;
  components: Component[];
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

const EditDependencyAction: FC<RowProps> = ({ row, refetch, components }) => {
  const { openDialog } = useModal();
  return (
    <EditAction
      action={() =>
        openDialog(DependencyDialog, {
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

const DetectButton: FC<{
  infosystem: Infosystem;
  refetch(): void;
  variant?: 'primary' | 'secondary';
}> = ({ infosystem, refetch, variant = 'secondary' }) => {
  const { showSuccess, showInfo } = useNotify();
  const mutation = useManagedMutation<number, unknown, void>({
    mutationFn: () =>
      infosystemsDetectDependencies({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data.created.length,
      ),
    errorMessage: translate('Unable to detect connections.'),
    refetch,
    closeModal: false,
    onSuccess: (count) =>
      count
        ? showSuccess(
            count === 1
              ? translate('1 new connection is suggested.')
              : translate('{count} new connections are suggested.', {
                  count,
                }),
          )
        : showInfo(translate('No new connections were found.')),
  });
  return (
    <BaseButton
      variant={variant}
      iconNode={<MagnifyingGlassIcon weight="bold" />}
      label={translate('Detect connections')}
      pending={mutation.isPending}
      onClick={() => mutation.mutate()}
    />
  );
};

const StatusCell: FC<{
  row: Dependency;
  canManage: boolean;
  refetch(): void;
}> = ({ row, canManage, refetch }) =>
  row.confirmed ? (
    <Badge variant="success">{translate('Confirmed')}</Badge>
  ) : (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant="warning">{translate('Suggestion')}</Badge>
      {canManage && <ReviewButtons row={row} refetch={refetch} />}
    </span>
  );

const ConnectionsTable: FC<{
  infosystem: Infosystem;
  rows: Dependency[];
  components: Component[];
  canManage: boolean;
  refetch(): void;
}> = ({ infosystem, rows, components, canManage, refetch }) => {
  const tableProps = useTable({
    table: `InfosystemDependencies-${infosystem.uuid}`,
    fetchData: createClientPaginatedFetcher(rows),
  });
  // The fetcher closes over the rows: fetch again when they change.
  useEffect(() => {
    tableProps.fetch();
  }, [rows]);

  const columns = useMemo<Column<Dependency>[]>(
    () => [
      {
        title: translate('From'),
        render: ({ row }) => row.from_component_name,
      },
      {
        title: translate('To'),
        render: ({ row }) => row.to_component_name,
      },
      {
        title: translate('Port'),
        render: ({ row }) =>
          renderFieldOrDash(
            row.port
              ? [row.port, row.protocol].filter(Boolean).join('/')
              : null,
          ),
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
      title={translate('Connections')}
      verboseName={translate('connections')}
      hasPagination={false}
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown
                row={row}
                refetch={refetch}
                data={{ components }}
                actions={[EditDependencyAction, DeleteDependencyAction]}
              />
            )
          : undefined
      }
      tableActions={
        canManage ? (
          <CreateModalButton
            dialog={DependencyDialog}
            resolve={{ components, refetch }}
            size="md"
            title={translate('Add connection')}
          />
        ) : undefined
      }
    />
  );
};

export const TopologyView: FC<{
  infosystem: Infosystem;
  canManage: boolean;
}> = ({ infosystem, canManage }) => {
  const queryClient = useQueryClient();
  const components = useAllComponents(infosystem.uuid);
  const dependencies = useDependencies(infosystem.uuid);
  const refetch = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: [DEPENDENCIES_QUERY_KEY, infosystem.uuid],
      }),
    [queryClient, infosystem.uuid],
  );

  // Dismissed suggestions are kept so that detection does not offer them
  // again; they are not shown.
  const rows = useMemo(
    () => (dependencies.data || []).filter((row) => !row.dismissed),
    [dependencies.data],
  );
  const graph = useMemo(() => {
    const edges = rows.map(toEdge);
    const { nodes } = foldVolumes(
      (components.data || []).map((component) => ({
        key: component.uuid,
        name: component.name,
        role: component.role,
        count: component.live_bindings_count,
      })),
      edges,
    );
    return { nodes, edges };
  }, [rows, components.data]);

  if (components.isLoading || dependencies.isLoading) {
    return <LoadingSpinner />;
  }
  if (components.error || dependencies.error) {
    return (
      <LoadingErred
        loadData={() => {
          components.refetch();
          dependencies.refetch();
        }}
      />
    );
  }

  const suggested = rows.filter((row) => !row.confirmed).length;
  const confirmed = rows.length - suggested;

  return (
    <div className="flex flex-col gap-5" data-testid="infosystem-topology">
      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="mb-1">{translate('Topology')}</h4>
            <p
              className="mb-0 text-sm text-tertiary"
              data-testid="topology-counts"
            >
              {rows.length
                ? [
                    confirmed === 1
                      ? translate('1 confirmed connection')
                      : translate('{count} confirmed connections', {
                          count: confirmed,
                        }),
                    suggested === 1
                      ? translate('1 suggestion to review')
                      : suggested
                        ? translate('{count} suggestions to review', {
                            count: suggested,
                          })
                        : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : translate(
                    'How the components depend on each other: which needs which to start, and which fails with which.',
                  )}
            </p>
          </div>
          {rows.length > 0 && (
            <span className="inline-flex flex-wrap gap-2">
              <BaseButton
                variant="tertiary"
                iconNode={<FileSvgIcon weight="bold" />}
                label={translate('Download SVG')}
                onClick={() =>
                  downloadTopologySvg(infosystem.name, graph.nodes, graph.edges)
                }
              />
              {canManage && (
                <DetectButton infosystem={infosystem} refetch={refetch} />
              )}
            </span>
          )}
        </CardContent>
      </Card>

      {rows.length ? (
        <>
          <div className="flex flex-col gap-2">
            <TopologyGraph nodes={graph.nodes} edges={graph.edges} />
            <p className="mb-0 hidden text-xs text-tertiary sm:block">
              {translate(
                'Solid arrows are confirmed dependencies; dashed ones are suggestions detected from security group rules. Volumes are shown on the card of the machines they belong to.',
              )}
            </p>
          </div>
          <ConnectionsTable
            infosystem={infosystem}
            rows={rows}
            components={components.data || []}
            canManage={canManage}
            refetch={refetch}
          />
        </>
      ) : (
        <EmptyState
          title={translate('No connections yet')}
          message={
            canManage
              ? translate(
                  'Detect them from the security group rules of the bound virtual machines, or add them by hand.',
                )
              : translate(
                  'No connections between the components you can see are recorded.',
                )
          }
          action={
            canManage ? (
              <span className="inline-flex flex-wrap justify-center gap-2">
                <DetectButton
                  infosystem={infosystem}
                  refetch={refetch}
                  variant="primary"
                />
                <CreateModalButton
                  dialog={DependencyDialog}
                  resolve={{ components: components.data || [], refetch }}
                  size="md"
                  title={translate('Add connection')}
                  variant="secondary"
                />
              </span>
            ) : undefined
          }
          data-testid="topology-empty"
        />
      )}
    </div>
  );
};

export const TopologyPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  const canManage = useCanManageInfosystems(infosystem?.customer);
  return infosystem ? (
    <TopologyView infosystem={infosystem} canManage={canManage} />
  ) : null;
};
