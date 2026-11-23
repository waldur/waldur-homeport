import { CaretDownIcon, PlusIcon } from '@phosphor-icons/react';
import { FC, useState } from 'react';
import type {
  BroadRule,
  DetectionHint,
  UnfilteredPort,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
} from 'waldur-ui';

import { translate } from '@/i18n';

import { formatComponentCount } from '../plural';

/**
 * What detection says beside the connections it suggests: the possible
 * connections it did not suggest, the rules that admit a whole range, and
 * the ports no security group filters.
 */
export interface DetectionReport {
  hints: DetectionHint[];
  broad_rules: BroadRule[];
  unfiltered_ports: UnfilteredPort[];
}

export const toDetectionReport = (
  data?: Partial<DetectionReport>,
): DetectionReport => ({
  hints: data?.hints || [],
  broad_rules: data?.broad_rules || [],
  unfiltered_ports: data?.unfiltered_ports || [],
});

const hasDetectionNotes = (report?: DetectionReport) =>
  Boolean(
    report &&
    (report.hints.length ||
      report.broad_rules.length ||
      report.unfiltered_ports.length),
  );

type Detail = Record<string, unknown> | undefined | null;

/** "high", "low", or undefined when detection did not say. */
export const getConfidence = (detail: Detail) =>
  detail?.confidence === 'low'
    ? 'low'
    : detail?.confidence === 'high'
      ? 'high'
      : undefined;

export const isWeak = (detail: Detail) => getConfidence(detail) === 'low';

const asText = (value: unknown) =>
  typeof value === 'string' && value ? value : undefined;

/**
 * "via network X / subnet Y", "via network X", or "via router R" with the
 * subnets it joins; null when the path is not known.
 */
export const formatVia = (via: unknown): string | null => {
  if (!via || typeof via !== 'object') return null;
  const path = via as Record<string, unknown>;
  const router = asText(path.router);
  const network = asText(path.network);
  const subnet = asText(path.subnet);
  const toSubnet = asText(path.to_subnet);
  if (router) {
    return subnet && toSubnet
      ? translate('via router {router}, from subnet {subnet} to {to}', {
          router,
          subnet,
          to: toSubnet,
        })
      : translate('via router {router}', { router });
  }
  if (network && subnet)
    return translate('via network {network} / subnet {subnet}', {
      network,
      subnet,
    });
  if (network) return translate('via network {network}', { network });
  if (subnet) return translate('via subnet {subnet}', { subnet });
  return null;
};

/** Why an edge is weak or a hint not suggested, in words of this page. */
const formatReason = (reason: unknown): string | undefined => {
  const text = asText(reason);
  if (!text) return undefined;
  return (
    {
      'rule admits the whole subnet/range': translate(
        'the rule admits a whole subnet or range, so it does not tell which component calls',
      ),
      'no shared network or router': translate('no shared network or router'),
      'the egress rules of the source do not admit it': translate(
        'the egress rules of the source do not admit it',
      ),
      'rule admits any port from the group': translate(
        'the rule admits any port from the group',
      ),
    }[text] || text
  );
};

type Rule = Record<string, unknown>;

/** "tcp/5432", "tcp/8000–8010", "any port". */
const formatPorts = (rule: Rule) => {
  const protocol = asText(rule.protocol);
  const from = typeof rule.from_port === 'number' ? rule.from_port : null;
  const to = typeof rule.to_port === 'number' ? rule.to_port : null;
  if (!protocol) return translate('any protocol');
  if (from === null || from < 1)
    return translate('any {protocol} port', { protocol });
  return to !== null && to !== from
    ? `${protocol}/${from}–${to}`
    : `${protocol}/${from}`;
};

const formatPeer = (rule: Rule) =>
  asText(rule.remote_group)
    ? translate('group {name}', { name: String(rule.remote_group) })
    : asText(rule.cidr) || translate('any address');

/** The ingress side: "postgres admits 10.10.3.0/24 on tcp/5432". */
const describeIngress = (rule: Rule) =>
  translate('{group} admits {peer} on {ports}', {
    group: asText(rule.security_group) || translate('a security group'),
    peer: formatPeer(rule),
    ports: formatPorts(rule),
  });

/** The egress side of the source: the rule, the default, or none. */
const describeEgress = (egress: unknown) => {
  if (egress === 'default')
    return translate('the default egress rule lets any traffic out');
  if (egress === 'none recorded')
    return translate('no egress rules are recorded, so traffic out is open');
  if (egress && typeof egress === 'object') {
    const rule = egress as Rule;
    return translate('{group} lets out to {peer} on {ports}', {
      group: asText(rule.security_group) || translate('a security group'),
      peer: formatPeer(rule),
      ports: formatPorts(rule),
    });
  }
  return null;
};

export const WeakBadge: FC<{ reason?: unknown }> = ({ reason }) => (
  <Badge
    variant="warning"
    tooltip={formatReason(reason) || translate('Low confidence')}
    data-testid="weak-badge"
  >
    {translate('Weak')}
  </Badge>
);

/**
 * Where a detected connection comes from: its path, why it is weak, and
 * each rule that produced it with its ingress and egress side.
 */
export const ConnectionEvidence: FC<{ detail: Detail }> = ({ detail }) => {
  const via = formatVia(detail?.via);
  const rules = Array.isArray(detail?.rules) ? (detail.rules as Rule[]) : [];
  const weak = isWeak(detail);
  if (!via && !rules.length && !weak) return null;
  return (
    <div
      className="flex flex-col gap-2 text-sm"
      data-testid="connection-evidence"
    >
      {via && <p className="mb-0 text-secondary">{via}</p>}
      {weak && (
        <p className="mb-0 text-tertiary">
          {translate('Weak: {reason}.', {
            reason: formatReason(detail?.reason) || translate('low confidence'),
          })}
        </p>
      )}
      {rules.length > 0 && (
        <>
          <p className="mb-0 font-medium text-primary">
            {rules.length === 1
              ? translate('Found in 1 rule')
              : translate('Found in {count} rules', { count: rules.length })}
          </p>
          <ul className="mb-0 flex list-none flex-col gap-2 ps-0">
            {rules.map((rule, index) => {
              const egress = describeEgress(rule.egress);
              const ruleVia = formatVia(rule.via);
              return (
                <li
                  key={String(rule.id ?? index)}
                  className="rounded-lg border border-secondary p-2"
                  data-testid="connection-rule"
                >
                  <div>
                    <span className="text-tertiary">
                      {translate('Ingress')}:
                    </span>{' '}
                    {describeIngress(rule)}
                  </div>
                  {egress && (
                    <div>
                      <span className="text-tertiary">
                        {translate('Egress')}:
                      </span>{' '}
                      {egress}
                    </div>
                  )}
                  {ruleVia && ruleVia !== via && (
                    <div className="text-tertiary">{ruleVia}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

const parsePort = (port: string) => (port ? Number(port) : null);

const isValidPort = (port: number | null) =>
  port === null || (Number.isInteger(port) && port > 0 && port < 65536);

const getHintKey = (hint: DetectionHint) =>
  `${hint.from_component}>${hint.to_component}:${hint.port ?? ''}:${hint.reason}`;

const HintRow: FC<{
  hint: DetectionHint;
  onAdd?(hint: DetectionHint, port: number | null): unknown;
}> = ({ hint, onAdd }) => {
  const [port, setPort] = useState('');
  const [pending, setPending] = useState(false);
  const portNumber = hint.port ?? parsePort(port);
  const via = formatVia(hint.via);
  const label = `${hint.from_component} → ${hint.to_component}`;
  return (
    <li
      className="flex flex-wrap items-center gap-3 py-2"
      data-testid="detection-hint"
    >
      <div className="me-auto flex flex-col">
        <span className="font-medium text-primary">
          {label}
          {hint.port ? ` : ${hint.port}` : ''}{' '}
          {hint.port === null && (
            <Badge variant="neutral" size="sm">
              {translate('port unknown')}
            </Badge>
          )}
        </span>
        <span className="text-sm text-tertiary">
          {[formatReason(hint.reason), via].filter(Boolean).join(' · ')}
        </span>
      </div>
      {onAdd && (
        <span className="inline-flex items-center gap-2">
          {hint.port === null && (
            <Input
              className="w-28"
              inputMode="numeric"
              placeholder={translate('Port (optional)')}
              aria-label={translate('Port for {connection}', {
                connection: label,
              })}
              value={port}
              onChange={(event) => setPort(event.target.value.trim())}
            />
          )}
          <BaseButton
            variant="secondary"
            size="sm"
            iconNode={<PlusIcon weight="bold" />}
            label={translate('Add as connection')}
            aria-label={translate('Add {connection} as a connection', {
              connection: label,
            })}
            pending={pending}
            disabled={!isValidPort(portNumber)}
            disabledReason={translate('The port is a number from 1 to 65535.')}
            onClick={async () => {
              setPending(true);
              try {
                await onAdd(hint, portNumber);
              } finally {
                setPending(false);
              }
            }}
          />
        </span>
      )}
    </li>
  );
};

/** The connections detection found possible but did not suggest. */
const HintsList: FC<{
  hints: DetectionHint[];
  onAdd?(hint: DetectionHint, port: number | null): unknown;
}> = ({ hints, onAdd }) =>
  hints.length ? (
    <Collapsible
      className="rounded-lg border border-secondary bg-card"
      data-testid="detection-hints"
    >
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-primary">
        <span className="inline-flex items-center gap-2">
          {translate('Possible connections not suggested')}
          <Badge variant="neutral" size="sm">
            {hints.length}
          </Badge>
        </span>
        <CaretDownIcon
          size={16}
          weight="bold"
          aria-hidden="true"
          className="transition-transform duration-200 group-data-[state=open]:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-4 pb-3">
          <p className="mb-0 text-sm text-tertiary">
            {translate(
              'Rules hint at these, but not enough to suggest them. Add one if you know it is real.',
            )}
          </p>
          <ul className="mb-0 list-none divide-y divide-[var(--border-secondary)] ps-0">
            {hints.map((hint) => (
              <HintRow key={getHintKey(hint)} hint={hint} onAdd={onAdd} />
            ))}
          </ul>
        </div>
      </CollapsibleContent>
    </Collapsible>
  ) : null;

/** "analytics-postgres admits 10.10.3.0/24 on port 5432 from 3 components…" */
export const describeBroadRule = (rule: BroadRule) => {
  const text = translate(
    '{component} admits {cidr} on port {port} from {sources}: connections from it are uncertain.',
    {
      component: rule.to_component,
      cidr: rule.cidr,
      port: rule.port,
      sources: formatComponentCount(rule.sources_count),
    },
  );
  return rule.summarized
    ? `${text} ${translate('None were suggested; add them by hand if they are real.')}`
    : text;
};

/** "Traffic to X is not filtered by security groups…", once per component. */
const describeUnfiltered = (component: string) =>
  translate(
    'Traffic to {name} is not filtered by security groups: connections to and from it can’t be detected.',
    { name: component },
  );

/**
 * The notices of a detection: the ports no security group filters, the
 * rules admitting a whole range, and the hints, which can be added as
 * connections when `onAddHint` is given.
 */
export const DetectionNotices: FC<{
  report: DetectionReport;
  onAddHint?(hint: DetectionHint, port: number | null): unknown;
}> = ({ report, onAddHint }) => {
  const unfiltered = new Map<string, UnfilteredPort[]>();
  for (const port of report.unfiltered_ports) {
    unfiltered.set(port.component, [
      ...(unfiltered.get(port.component) || []),
      port,
    ]);
  }
  if (!hasDetectionNotes(report)) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="detection-notices">
      {[...unfiltered.entries()].map(([component, ports]) => (
        <AlertItem
          key={component}
          type="floating"
          variant="warning"
          iconSize="sm"
          title={describeUnfiltered(component)}
          body={ports
            .map((port) =>
              [port.instance, port.port, port.ips.join(', ')]
                .filter(Boolean)
                .join(' · '),
            )
            .join('; ')}
          data-testid="unfiltered-notice"
        />
      ))}
      {report.broad_rules.map((rule) => (
        <AlertItem
          key={`${rule.to_component}:${rule.security_group}:${rule.cidr}:${rule.port}`}
          type="floating"
          variant="info"
          iconSize="sm"
          title={describeBroadRule(rule)}
          body={translate('Rule of security group {group}, {protocol}.', {
            group: rule.security_group,
            protocol: rule.protocol,
          })}
          data-testid="broad-rule-notice"
        />
      ))}
      <HintsList hints={report.hints} onAdd={onAddHint} />
    </div>
  );
};
