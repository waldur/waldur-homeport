import {
  ArrowRightIcon,
  ChecksIcon,
  CheckIcon,
  FileSvgIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react';
import { FC, useMemo, useState } from 'react';

import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  FormField,
  FormLabel,
  Input,
  NativeSelect,
  NoResult,
  RadioGroup,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { formatLikelyConnectionCount, formatWeakOnesCount } from '../plural';
import { getGraphLegend } from '../topology/describeTopology';
import {
  ConnectionEvidence,
  DetectionNotices,
  formatVia,
  WeakBadge,
} from '../topology/detection';
import { downloadTopologySvg } from '../topology/exportTopology';
import { foldVolumes, TopologyEdge } from '../topology/graph';
import { getCriticalityOptions, getTypeOptions } from '../topology/labels';
import { TopologyGraph } from '../topology/TopologyGraph';

import {
  ConnectionStatus,
  countConnections,
  Criticality,
  DependencyType,
  DraftConnection,
  findCycle,
  getConnectionKey,
  getOpenHints,
  hintToConnection,
  isWeakConnection,
  WizardDraft,
} from './model';

/** The headline over the graph: what was detected, and how sure it is. */
const getSummary = (counts: ReturnType<typeof countConnections>) => {
  if (!counts.total)
    return translate(
      'No connections were found in security group rules. Add the dependencies you know of by hand.',
    );
  if (!counts.weak)
    return counts.total === 1
      ? translate(
          'We detected 1 possible connection from security group rules. Confirm whether it is a real dependency — {confirmed} of 1 confirmed.',
          counts,
        )
      : translate(
          'We detected {total} possible connections from security group rules. Confirm which are real dependencies — {confirmed} of {total} confirmed.',
          counts,
        );
  if (!counts.likely)
    return counts.total === 1
      ? translate(
          'We detected 1 weak connection from security group rules: the rule does not tell for sure. Confirm it only if it is real — {confirmed} of 1 confirmed.',
          counts,
        )
      : translate(
          'We detected {total} weak connections from security group rules: the rules do not tell for sure. Confirm only the real ones — {confirmed} of {total} confirmed.',
          counts,
        );
  return translate(
    'From security group rules: {likely}, {weak}. Weak ones stay unconfirmed until you confirm them — {confirmed} of {total} confirmed.',
    {
      likely: formatLikelyConnectionCount(counts.likely),
      weak: formatWeakOnesCount(counts.weak),
      confirmed: counts.confirmed,
      total: counts.total,
    },
  );
};

const SourceBadge: FC<{ connection: DraftConnection }> = ({ connection }) => {
  if (connection.status === 'confirmed')
    return <Badge variant="success">{translate('Confirmed dependency')}</Badge>;
  if (connection.status === 'dismissed')
    return <Badge variant="neutral">{translate('Dismissed')}</Badge>;
  return connection.origin === 'detected' ? (
    <Badge variant="info">{translate('Detected from security groups')}</Badge>
  ) : (
    <Badge variant="info">{translate('Added by hand')}</Badge>
  );
};

const AddConnection: FC<{
  draft: WizardDraft;
  onAdd(connection: DraftConnection): void;
}> = ({ draft, onAdd }) => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [port, setPort] = useState('');
  const portNumber = port ? Number(port) : null;
  const key = getConnectionKey(from, to, portNumber);
  const reason =
    !from || !to
      ? translate('Choose both components.')
      : from === to
        ? translate('A component cannot depend on itself.')
        : portNumber !== null &&
            !(
              Number.isInteger(portNumber) &&
              portNumber > 0 &&
              portNumber < 65536
            )
          ? translate('The port is a number from 1 to 65535.')
          : draft.connections.some((connection) => connection.key === key)
            ? translate('This connection is listed already.')
            : undefined;
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      data-testid="add-connection"
    >
      {(
        [
          ['from', translate('Source'), from, setFrom],
          ['to', translate('Target'), to, setTo],
        ] as const
      ).map(([id, label, value, setValue]) => (
        <FormField
          key={id}
          controlId={`connection-${id}`}
          className="sm:col-span-4"
        >
          <FormLabel>{label}</FormLabel>
          <NativeSelect
            id={`connection-${id}`}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          >
            <option value="">{translate('Select a component')}</option>
            {draft.components.map((component) => (
              <option key={component.key} value={component.key}>
                {component.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      ))}
      <FormField controlId="connection-port" className="sm:col-span-2">
        <FormLabel>{translate('Port')}</FormLabel>
        <Input
          id="connection-port"
          inputMode="numeric"
          value={port}
          onChange={(event) => setPort(event.target.value.trim())}
        />
      </FormField>
      <div className="sm:col-span-2">
        <BaseButton
          variant="secondary"
          iconNode={<PlusIcon weight="bold" />}
          label={translate('Add')}
          disabled={Boolean(reason)}
          disabledReason={reason}
          onClick={() => {
            onAdd({
              key,
              from,
              to,
              port: portNumber,
              protocol: portNumber ? 'tcp' : '',
              origin: 'user',
              status: 'confirmed',
              type: 'depends_on',
              criticality: 'hard',
            });
            setPort('');
          }}
        />
      </div>
    </div>
  );
};

export const TopologyStep: FC<{
  draft: WizardDraft;
  onChange(draft: WizardDraft): void;
  loading: boolean;
  erred: boolean;
  reload(): void;
}> = ({ draft, onChange, loading, erred, reload }) => {
  const [selectedKey, setSelectedKey] = useState<string>();
  const [cycleError, setCycleError] = useState<string>();
  const graph = useMemo(() => {
    const edges: TopologyEdge[] = draft.connections.map((connection) => ({
      key: connection.key,
      from: connection.from,
      to: connection.to,
      port: connection.port,
      status: connection.status,
      type: connection.type,
      criticality: connection.criticality,
      confidence: connection.confidence,
    }));
    const { nodes } = foldVolumes(
      draft.components.map((component) => ({
        key: component.key,
        name: component.name,
        role: component.role,
        count: component.resources.length,
        volumesOf: component.volumesOf,
        ...(component.reference
          ? {
              reference: {
                infosystemName: component.reference.infosystemName,
                broken: false,
              },
            }
          : {}),
      })),
      edges,
    );
    return { nodes, edges };
  }, [draft.components, draft.connections]);
  if (loading) return <LoadingSpinner />;
  if (erred)
    return (
      <LoadingErred
        loadData={reload}
        message={translate('Unable to detect connections.')}
      />
    );
  const nameOf = new Map(
    draft.components.map((component) => [component.key, component.name]),
  );
  const describe = (connection: DraftConnection) =>
    `${nameOf.get(connection.from)} → ${nameOf.get(connection.to)}${
      connection.port ? ` : ${connection.port}` : ''
    }`;
  const detected = draft.connections.filter((c) => c.origin === 'detected');
  const counts = countConnections(detected);
  const selected = draft.connections.find((c) => c.key === selectedKey);
  const keyOfName = new Map(
    draft.components.map((component) => [component.name.trim(), component.key]),
  );
  const report = draft.detection
    ? {
        ...draft.detection,
        hints: getOpenHints(
          draft.detection.hints,
          draft.connections,
          keyOfName,
        ),
      }
    : undefined;
  const likelyPending = draft.connections.filter(
    (c) =>
      c.origin === 'detected' && c.status === 'pending' && !isWeakConnection(c),
  );

  const apply = (connections: DraftConnection[]) => {
    const cycle = findCycle(connections);
    if (cycle) {
      setCycleError(
        translate('This would close a cycle: {cycle}.', {
          cycle: cycle.map((item) => nameOf.get(item)).join(' → '),
        }),
      );
      return false;
    }
    setCycleError(undefined);
    onChange({ ...draft, connections });
    return true;
  };
  const update = (key: string, change: Partial<DraftConnection>) =>
    apply(
      draft.connections.map((connection) =>
        connection.key === key ? { ...connection, ...change } : connection,
      ),
    );
  const setStatus = (key: string, status: ConnectionStatus) =>
    update(key, { status });

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
      <div className="md:col-span-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="mb-0" data-testid="topology-summary">
            {getSummary(counts)}
          </p>
          {likelyPending.length > 0 && counts.weak > 0 && (
            <BaseButton
              variant="secondary"
              size="sm"
              iconNode={<ChecksIcon weight="bold" />}
              label={translate('Confirm the likely ones ({count})', {
                count: likelyPending.length,
              })}
              onClick={() => {
                const keys = new Set(likelyPending.map((c) => c.key));
                apply(
                  draft.connections.map((connection) =>
                    keys.has(connection.key)
                      ? { ...connection, status: 'confirmed' }
                      : connection,
                  ),
                );
              }}
            />
          )}
        </div>
        {cycleError && (
          <AlertItem variant="error" iconSize="sm" title={cycleError} />
        )}

        {graph.nodes.length > 0 && (
          <div className="hidden justify-end sm:flex">
            <BaseButton
              variant="tertiary"
              size="sm"
              iconNode={<FileSvgIcon weight="bold" />}
              label={translate('Download SVG')}
              onClick={() =>
                downloadTopologySvg(
                  draft.name || translate('infosystem'),
                  graph.nodes,
                  graph.edges,
                )
              }
            />
          </div>
        )}
        <TopologyGraph
          nodes={graph.nodes}
          edges={graph.edges}
          dismissed="faint"
          selectedEdge={selectedKey}
          onSelectEdge={setSelectedKey}
          describeEdge={(edge) =>
            describe(draft.connections.find((c) => c.key === edge.key))
          }
        />
        {graph.nodes.length > 0 && (
          <p className="-mt-3 mb-0 hidden text-xs text-tertiary sm:block">
            {getGraphLegend()}
          </p>
        )}

        {report && (
          <DetectionNotices
            report={report}
            onAddHint={(hint, port) => {
              const connection = hintToConnection(hint, keyOfName, port);
              if (!connection) return;
              if (draft.connections.some((c) => c.key === connection.key)) {
                setSelectedKey(connection.key);
                return;
              }
              if (apply([...draft.connections, connection]))
                setSelectedKey(connection.key);
            }}
          />
        )}

        {draft.connections.length ? (
          <ul className="mb-0 flex flex-col gap-2" data-testid="connections">
            {draft.connections.map((connection) => {
              const via = formatVia(connection.detail?.via);
              return (
                <li
                  key={connection.key}
                  className={cn(
                    'border rounded-lg p-3 flex flex-wrap items-center gap-3',
                    connection.key === selectedKey
                      ? 'border-brand'
                      : 'border-secondary',
                    connection.status === 'dismissed' && 'opacity-60',
                  )}
                  data-testid="connection"
                >
                  <div className="me-auto flex flex-col items-start">
                    <BaseButton
                      variant="text-primary"
                      iconNode={<ArrowRightIcon weight="bold" />}
                      label={describe(connection)}
                      aria-pressed={connection.key === selectedKey}
                      onClick={() => setSelectedKey(connection.key)}
                    />
                    {via && (
                      <span
                        className="text-xs text-tertiary"
                        data-testid="connection-via"
                      >
                        {via}
                      </span>
                    )}
                  </div>
                  {isWeakConnection(connection) && (
                    <WeakBadge reason={connection.detail?.reason} />
                  )}
                  <SourceBadge connection={connection} />
                  {connection.status !== 'confirmed' && (
                    <BaseButton
                      variant="success"
                      size="sm"
                      iconNode={<CheckIcon weight="bold" />}
                      label={translate('Confirm')}
                      onClick={() => setStatus(connection.key, 'confirmed')}
                    />
                  )}
                  {connection.status !== 'dismissed' && (
                    <BaseButton
                      variant="tertiary"
                      size="sm"
                      iconNode={<XIcon weight="bold" />}
                      label={translate('Dismiss')}
                      onClick={() => setStatus(connection.key, 'dismissed')}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <NoResult
            title={translate('No connections')}
            message={translate('Add one below when a component needs another.')}
            noAction
          />
        )}

        <AddConnection
          draft={draft}
          onAdd={(connection) => {
            if (apply([...draft.connections, connection]))
              setSelectedKey(connection.key);
          }}
        />
      </div>

      <Card bordered className="md:col-span-4 md:sticky md:top-4">
        <CardHeader>
          <CardTitle>
            {selected ? describe(selected) : translate('Connection')}
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="connection-panel">
          {selected ? (
            <div className="flex flex-col gap-4">
              <span className="inline-flex flex-wrap gap-2">
                <SourceBadge connection={selected} />
                {isWeakConnection(selected) && (
                  <WeakBadge reason={selected.detail?.reason} />
                )}
              </span>
              <ConnectionEvidence detail={selected.detail} />
              <RadioGroup<DependencyType>
                label={translate('Dependency type')}
                options={getTypeOptions()}
                value={selected.type}
                onValueChange={(type) => update(selected.key, { type })}
              />
              <RadioGroup<Criticality>
                label={translate('Criticality')}
                options={getCriticalityOptions()}
                value={selected.criticality}
                onValueChange={(criticality) =>
                  update(selected.key, { criticality })
                }
              />
            </div>
          ) : (
            <p className="mb-0 text-tertiary">
              {translate(
                'Select a connection to set its type and criticality.',
              )}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
