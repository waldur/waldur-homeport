import {
  CheckIcon,
  FileSvgIcon,
  GraphIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Component,
  Dependency,
  DetectionHint,
  Infosystem,
  infosystemDependenciesCreate,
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
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { useNotify } from '@/store/notify';
import { ActionsDropdown, ActionsMenu } from '@/table/ActionsDropdown';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { useAllComponents } from '../estimate/EstimateParts';
import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { getGraphLegend } from './describeTopology';
import {
  ConnectionEvidence,
  DetectionNotices,
  DetectionReport,
  formatVia,
  isWeak,
  toDetectionReport,
  WeakBadge,
} from './detection';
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

const ComponentFormDialog = lazyComponent(() =>
  import('../components/ComponentFormDialog').then((module) => ({
    default: module.ComponentFormDialog,
  })),
);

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

/** Detects connections from security-group rules; ``onDetected`` gets
 * what detection said beside the connections it stored. */
const useDetect = (
  infosystem: Infosystem,
  refetch: () => void,
  onDetected?: (report: DetectionReport) => void,
) => {
  const { showSuccess, showInfo } = useNotify();
  return useManagedMutation<number, unknown, void>({
    mutationFn: () =>
      infosystemsDetectDependencies({ path: { uuid: infosystem.uuid } }).then(
        (response) => {
          onDetected?.(toDetectionReport(response.data));
          return response.data.created?.length || 0;
        },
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
};

const StatusCell: FC<{
  row: Dependency;
  canManage: boolean;
  refetch(): void;
}> = ({ row, canManage, refetch }) =>
  row.confirmed ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant="success">{translate('Confirmed')}</Badge>
      {isWeak(row.detail) && <WeakBadge reason={row.detail?.reason} />}
    </span>
  ) : (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant="warning">{translate('Suggestion')}</Badge>
      {isWeak(row.detail) && <WeakBadge reason={row.detail?.reason} />}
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
        render: ({ row }) => {
          const via = formatVia(row.detail?.via);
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
      verboseName={translate('connections')}
      hideTitle
      hasPagination={false}
      expandableRow={({ row }) => (
        <div className="p-4">
          {Array.isArray(row.detail?.rules) || row.detail?.via ? (
            <ConnectionEvidence detail={row.detail} />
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

/** The connections as a list, opened from the topology's Actions. */
export const ConnectionsDialog: FC<{
  resolve: { infosystem: Infosystem; canManage: boolean };
}> = ({ resolve: { infosystem, canManage } }) => {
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
  const rows = useMemo(
    () => (dependencies.data || []).filter((row) => !row.dismissed),
    [dependencies.data],
  );
  return (
    <ModalDialog
      title={translate('Connections')}
      iconNode={<GraphIcon weight="bold" />}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <ConnectionsTable
        infosystem={infosystem}
        rows={rows}
        components={components.data || []}
        canManage={canManage}
        refetch={refetch}
      />
    </ModalDialog>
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
  const { showSuccess, showError, showErrorResponse } = useNotify();
  // Kept until the page reloads: detection stores only the connections.
  const [report, setReport] = useState<DetectionReport>();
  const detection = useDetect(infosystem, refetch, setReport);
  const { openDialog } = useModal();
  const refetchAll = useCallback(() => {
    components.refetch();
    return refetch();
  }, [components, refetch]);
  const showConnections = () =>
    openDialog(ConnectionsDialog, {
      resolve: { infosystem, canManage },
      size: 'xl',
    });
  const addConnection = () =>
    openDialog(DependencyDialog, {
      resolve: { components: components.data || [], refetch },
    });
  const editComponent = (key: string) => {
    const component = (components.data || []).find((c) => c.uuid === key);
    if (component) {
      openDialog(ComponentFormDialog, {
        resolve: { infosystem, component, refetch: refetchAll },
        size: 'lg',
      });
    }
  };
  const editConnection = (key: string) => {
    const dependency = (dependencies.data || []).find((d) => d.uuid === key);
    if (dependency) {
      openDialog(DependencyDialog, {
        resolve: { components: components.data || [], dependency, refetch },
      });
    }
  };
  const getOpenHints = (hints: DetectionHint[]) =>
    hints.filter(
      (hint) =>
        !(dependencies.data || []).some(
          (row) =>
            row.from_component_name === hint.from_component &&
            row.to_component_name === hint.to_component &&
            (hint.port === null || row.port === hint.port),
        ),
    );
  const addHint = async (hint: DetectionHint, port: number | null) => {
    const uuidOf = new Map(
      (components.data || []).map((component) => [
        component.name,
        component.uuid,
      ]),
    );
    try {
      await infosystemDependenciesCreate({
        body: {
          from_component: uuidOf.get(hint.from_component),
          to_component: uuidOf.get(hint.to_component),
          port,
          protocol: port ? hint.protocol || 'tcp' : null,
          type: 'depends_on',
          criticality: 'hard',
          confirmed: true,
        },
      });
      showSuccess(translate('The connection has been added.'));
      await refetch();
    } catch (error) {
      const cycle = getCycleMessage(error);
      if (cycle) showError(cycle);
      else showErrorResponse(error, translate('Unable to add the connection.'));
    }
  };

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
        ...(component.kind === 'reference'
          ? {
              reference: {
                infosystemName: component.referenced_infosystem_name,
                broken: component.broken,
              },
            }
          : {}),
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
  const weak = rows.filter(
    (row) => !row.confirmed && isWeak(row.detail),
  ).length;
  const confirmed = rows.length - suggested;
  const notices = report
    ? { ...report, hints: getOpenHints(report.hints) }
    : undefined;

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
                    weak === 1
                      ? suggested === 1
                        ? translate('it is weak')
                        : translate('1 of them weak')
                      : weak
                        ? weak === suggested
                          ? translate('all of them weak')
                          : translate('{count} of them weak', { count: weak })
                        : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : translate(
                    'How the components depend on each other: which needs which to start, and which fails with which.',
                  )}
            </p>
          </div>
          <ActionsMenu label={translate('Actions')} toggle="labeled">
            {rows.length > 0 && (
              <ActionItem
                title={translate('Show connections')}
                iconNode={<ListIcon weight="bold" />}
                action={showConnections}
              />
            )}
            {canManage && (
              <ActionItem
                title={translate('Add connection')}
                iconNode={<PlusIcon weight="bold" />}
                action={addConnection}
              />
            )}
            {rows.length > 0 && (
              <ActionItem
                title={translate('Download SVG')}
                iconNode={<FileSvgIcon weight="bold" />}
                action={() =>
                  downloadTopologySvg(infosystem.name, graph.nodes, graph.edges)
                }
              />
            )}
            {canManage && (
              <ActionItem
                title={translate('Detect connections')}
                iconNode={<MagnifyingGlassIcon weight="bold" />}
                action={() => detection.mutate()}
                disabled={detection.isPending}
              />
            )}
          </ActionsMenu>
        </CardContent>
        {rows.length > 0 && (
          <CardContent className="pt-0 flex flex-col gap-2">
            <TopologyGraph
              nodes={graph.nodes}
              edges={graph.edges}
              onSelectNode={canManage ? editComponent : undefined}
              onSelectEdge={canManage ? editConnection : undefined}
            />
            <p className="mb-0 hidden text-xs text-tertiary sm:block">
              {getGraphLegend()}
              {canManage && (
                <span className="ms-1">
                  {translate('Click a component or a connection to change it.')}
                </span>
              )}
            </p>
          </CardContent>
        )}
      </Card>

      {notices && (
        <DetectionNotices
          report={notices}
          onAddHint={canManage ? addHint : undefined}
        />
      )}

      {rows.length ? null : (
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
                <BaseButton
                  variant="primary"
                  iconNode={<MagnifyingGlassIcon weight="bold" />}
                  label={translate('Detect connections')}
                  pending={detection.isPending}
                  onClick={() => detection.mutate()}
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
