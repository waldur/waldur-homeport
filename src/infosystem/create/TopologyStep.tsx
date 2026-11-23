import {
  ArrowRightIcon,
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
  WizardDraft,
} from './model';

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
          ['from', translate('From'), from, setFrom],
          ['to', translate('To'), to, setTo],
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
    }));
    const { nodes } = foldVolumes(
      draft.components.map((component) => ({
        key: component.key,
        name: component.name,
        role: component.role,
        count: component.resources.length,
        volumesOf: component.volumesOf,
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

  const update = (key: string, change: Partial<DraftConnection>) => {
    const connections = draft.connections.map((connection) =>
      connection.key === key ? { ...connection, ...change } : connection,
    );
    const cycle = findCycle(connections);
    if (cycle) {
      setCycleError(
        translate('This would close a cycle: {cycle}.', {
          cycle: cycle.map((item) => nameOf.get(item)).join(' → '),
        }),
      );
      return;
    }
    setCycleError(undefined);
    onChange({ ...draft, connections });
  };
  const setStatus = (key: string, status: ConnectionStatus) =>
    update(key, { status });

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
      <div className="md:col-span-8 flex flex-col gap-5">
        <p className="mb-0" data-testid="topology-summary">
          {counts.total === 1
            ? translate(
                'We detected 1 possible connection from security group rules. Confirm whether it is a real dependency — {confirmed} of 1 confirmed.',
                counts,
              )
            : counts.total
              ? translate(
                  'We detected {total} possible connections from security group rules. Confirm which are real dependencies — {confirmed} of {total} confirmed.',
                  counts,
                )
              : translate(
                  'No connections were found in security group rules. Add the dependencies you know of by hand.',
                )}
        </p>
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

        {draft.connections.length ? (
          <ul className="mb-0 flex flex-col gap-2" data-testid="connections">
            {draft.connections.map((connection) => (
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
                <BaseButton
                  variant="text-primary"
                  className="me-auto"
                  iconNode={<ArrowRightIcon weight="bold" />}
                  label={describe(connection)}
                  aria-pressed={connection.key === selectedKey}
                  onClick={() => setSelectedKey(connection.key)}
                />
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
            ))}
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
            const connections = [...draft.connections, connection];
            const cycle = findCycle(connections);
            if (cycle) {
              setCycleError(
                translate('This would close a cycle: {cycle}.', {
                  cycle: cycle.map((item) => nameOf.get(item)).join(' → '),
                }),
              );
              return;
            }
            setCycleError(undefined);
            onChange({ ...draft, connections });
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
              <SourceBadge connection={selected} />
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
              {Array.isArray(selected.detail?.rules) && (
                <div className="text-sm text-tertiary">
                  {translate('Found in:')}{' '}
                  {(selected.detail.rules as Record<string, unknown>[])
                    .map((rule) =>
                      [
                        rule.security_group,
                        rule.remote_group
                          ? translate('from group {name}', {
                              name: String(rule.remote_group),
                            })
                          : translate('from {cidr}', {
                              cidr: String(rule.cidr),
                            }),
                      ].join(' '),
                    )
                    .join('; ')}
                </div>
              )}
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
