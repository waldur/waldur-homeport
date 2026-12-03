import {
  FileSvgIcon,
  GraphIcon,
  ImageIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useMemo, useState } from 'react';
import {
  Dependency,
  DetectionHint,
  InfosystemEnvironment,
  infosystemDependenciesCreate,
  infosystemEnvironmentsDetectDependencies,
} from 'waldur-js-client';

import { BaseButton, Card, CardContent, EmptyState } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useNotify } from '@/store/notify';
import { ActionsMenu } from '@/table/ActionsDropdown';

import { useAllComponents } from '../estimate/EstimateParts';
import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { ConnectionsTable } from './ConnectionsTable';
import { DependencyEditor } from './DependencyDialog';
import { getGraphLegend } from './describeTopology';
import {
  detailOf,
  DetectionNotices,
  DetectionReport,
  isWeak,
  toDetectionReport,
} from './detection';
import { downloadTopologyPng, downloadTopologySvg } from './exportTopology';
import { foldVolumes } from './graph';
import {
  DEPENDENCIES_QUERY_KEY,
  getCycleMessage,
  toEdge,
  useDependencies,
} from './queries';
import { TopologyGraph } from './TopologyGraph';

const ComponentEditDialog = lazyComponent(() =>
  import('../components/ComponentEditDialog').then((module) => ({
    default: module.ComponentEditDialog,
  })),
);

const DependencyDialog = lazyComponent(() =>
  import('./DependencyDialog').then((module) => ({
    default: module.DependencyDialog,
  })),
);

/** Detects connections from security-group rules; ``onDetected`` gets
 * what detection said beside the connections it stored. */
const useDetect = (
  infosystem: InfosystemEnvironment,
  refetch: () => void,
  onDetected?: (report: DetectionReport) => void,
) => {
  const { showSuccess, showInfo } = useNotify();
  return useManagedMutation<number, unknown, void>({
    mutationFn: () =>
      infosystemEnvironmentsDetectDependencies({
        path: { uuid: infosystem.uuid },
      }).then((response) => {
        onDetected?.(toDetectionReport(response.data));
        return response.data.created?.length || 0;
      }),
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

/** The connections as a list, opened from the topology's Actions. */
export const ConnectionsDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment; canManage: boolean };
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
  // Edited in place: another dialog would replace this one.
  const [editing, setEditing] = useState<Dependency | 'new' | null>(null);
  const close = () => setEditing(null);
  return (
    <ModalDialog
      title={translate('Connections')}
      iconNode={<GraphIcon weight="bold" />}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      {editing && (
        <div className="mb-4">
          <DependencyEditor
            key={editing === 'new' ? 'new' : editing.uuid}
            components={components.data || []}
            dependency={editing === 'new' ? undefined : editing}
            refetch={refetch}
            onSaved={close}
            onCancel={close}
          />
        </div>
      )}
      <ConnectionsTable
        infosystem={infosystem}
        rows={rows}
        components={components.data || []}
        canManage={canManage}
        refetch={refetch}
        onEdit={(dependency) => setEditing(dependency)}
        tableActions={
          <BaseButton
            variant="primary"
            size="lg"
            iconNode={<PlusIcon weight="bold" />}
            label={translate('Add connection')}
            onClick={() => setEditing('new')}
          />
        }
      />
    </ModalDialog>
  );
};

export const TopologyView: FC<{
  infosystem: InfosystemEnvironment;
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
      openDialog(ComponentEditDialog, {
        resolve: { infosystem, component, refetch: refetchAll },
        size: 'xl',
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
        // One resource behind a bound component: it fails with that one.
        spof: component.kind === 'bound' && component.live_bindings_count === 1,
        ...(component.kind === 'reference'
          ? {
              reference: {
                infosystemName: component.referenced_environment_name,
                broken: component.broken,
              },
            }
          : {}),
      })),
      edges,
    );
    return { nodes, edges };
  }, [rows, components.data]);

  // A connection joins two components: with fewer there is nothing to
  // detect or add.
  const componentCount = (components.data || []).length;
  const canConnect = componentCount >= 2;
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
    (row) => !row.confirmed && isWeak(detailOf(row)),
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
          {(rows.length > 0 || (canManage && canConnect)) && (
            <ActionsMenu label={translate('Actions')} toggle="labeled">
              {rows.length > 0 && (
                <ActionItem
                  title={translate('Show connections')}
                  iconNode={<ListIcon weight="bold" />}
                  action={showConnections}
                />
              )}
              {canManage && canConnect && (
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
                    downloadTopologySvg(
                      infosystem.name,
                      graph.nodes,
                      graph.edges,
                    )
                  }
                />
              )}
              {rows.length > 0 && (
                <ActionItem
                  title={translate('Download PNG')}
                  iconNode={<ImageIcon weight="bold" />}
                  action={() =>
                    downloadTopologyPng(
                      infosystem.name,
                      graph.nodes,
                      graph.edges,
                    ).catch((error) => showError(error.message))
                  }
                />
              )}
              {canManage && canConnect && (
                <ActionItem
                  title={translate('Detect connections')}
                  iconNode={<MagnifyingGlassIcon weight="bold" />}
                  action={() => detection.mutate()}
                  disabled={detection.isPending}
                />
              )}
            </ActionsMenu>
          )}
        </CardContent>
        {/* The components are drawn before any connection is known, so a
            new infosystem shows its parts. */}
        {graph.nodes.length > 0 && (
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

      {rows.length ? null : !canConnect ? (
        <EmptyState
          title={translate('Add components first')}
          message={translate(
            'A connection joins two components, and this infosystem has {count}. Add components, by hand, from a template or by discovering its resources, then connect them here.',
            { count: componentCount },
          )}
          action={
            canManage ? (
              <Link
                state="infosystem.components"
                params={{ infosystem_uuid: infosystem.uuid }}
                label={translate('Go to components')}
              />
            ) : undefined
          }
          data-testid="topology-needs-components"
        />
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
                <BaseButton
                  variant="primary"
                  size="lg"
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
  const canManage = useCanManageInfosystems(
    infosystem?.customer,
    infosystem?.uuid,
  );
  return infosystem ? (
    <TopologyView infosystem={infosystem} canManage={canManage} />
  ) : null;
};
