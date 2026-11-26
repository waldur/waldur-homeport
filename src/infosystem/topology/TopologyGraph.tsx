import {
  CSSProperties,
  FC,
  KeyboardEvent as ReactKeyboardEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Badge, BaseButton, Card, cn, Tooltip } from 'waldur-ui';

import { useDiagramTokens } from '@/core/diagram/palette';
import { ScrollRegion } from '@/core/diagram/ScrollRegion';
import { translate } from '@/i18n';

import { formatResourceCount } from '../plural';
import { getRoleLabel } from '../utils';

import {
  describeTopology,
  getEdgeLabel,
  TopologyTextList,
} from './describeTopology';
import {
  EDGE_CAP,
  EDGE_DASH,
  EDGE_WIDTH,
  edgeColorRole,
} from './exportTopology';
import {
  EDGE_LOOKS,
  EdgeLook,
  formatNodeReference,
  formatVolumeChip,
  getEdgeLook,
  layoutGraph,
  NODE_HEIGHT,
  NODE_WIDTH,
  TopologyEdge,
  TopologyNode,
  BundledEdge,
} from './graph';
import { RoleIcon } from './roleIcons';

/** A drawing wider than its box is shrunk to fit, down to this scale. */
const MIN_SCALE = 0.55;

/** The width of the box the graph is drawn in, as it changes. */
const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

export interface TopologyGraphProps {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  /** Dismissed edges are drawn faint, or not at all. */
  dismissed?: 'faint' | 'hidden';
  selectedEdge?: string;
  onSelectEdge?(key: string): void;
  /** Makes each component a button, as the proposal diagram's nodes are. */
  onSelectNode?(key: string): void;
  /** For the edge's label and tooltip. */
  describeEdge?(edge: TopologyEdge): string;
}

/** What a card shows, for its name: role, single point of failure, count. */
const describeNode = (node: TopologyNode) =>
  [
    node.role && getRoleLabel(node.role),
    node.spof && translate('single point of failure'),
    node.count !== undefined && node.count !== null
      ? formatResourceCount(node.count)
      : null,
  ]
    .filter(Boolean)
    .join(', ');

/**
 * The components of an infosystem as cards in layers, those nothing depends
 * on at the top, with an arrow for each connection: solid when confirmed,
 * dashed when only suggested, dotted when the suggestion is weak. Drawn
 * from the width it is given; on a phone the list of connections beside it
 * carries the same facts, so the graph is left out there.
 */
export const TopologyGraph: FC<TopologyGraphProps> = ({
  nodes,
  edges,
  dismissed = 'hidden',
  selectedEdge,
  onSelectEdge,
  onSelectNode,
  describeEdge,
}) => {
  const [ref, width] = useWidth();
  const tokens = useDiagramTokens();
  const textId = useId();
  // The drawing paints with the tokens themselves, so it follows the theme;
  // an export resolves them.
  const color = (look: EdgeLook) => `var(${tokens[edgeColorRole(look)]})`;
  const shown = useMemo(
    () =>
      dismissed === 'hidden'
        ? edges.filter((edge) => edge.status !== 'dismissed')
        : edges,
    [edges, dismissed],
  );
  const layout = useMemo(
    () => layoutGraph(nodes, shown, width),
    [nodes, shown, width],
  );
  // Zoom to fit: a drawing wider than the box is shrunk, unless the user
  // asks for its actual size (the box then scrolls).
  const [fit, setFit] = useState(true);
  const fitScale =
    width > 0 && layout.width > width
      ? Math.max(MIN_SCALE, (width - 2) / layout.width)
      : 1;
  const scale = fit ? fitScale : 1;
  const text = useMemo(() => describeTopology(nodes, shown), [nodes, shown]);
  const names = useMemo(
    () => new Map(nodes.map((node) => [node.key, node.name])),
    [nodes],
  );
  const describe =
    describeEdge ||
    ((edge: TopologyEdge) =>
      `${names.get(edge.from)} → ${names.get(edge.to)}${
        edge.port ? ` :${edge.port}` : ''
      }`);
  const edgeTitle = (edge: BundledEdge) =>
    edge.keys.length > 1
      ? `${names.get(edge.from)} → ${names.get(edge.to)} ${edge.label}`
      : `${describe(edge)} (${getEdgeLabel(edge)})`;

  return (
    // Measured outside the scrolling box, whose content may be wider.
    <div ref={ref} className="hidden sm:block">
      <ScrollRegion
        className="overflow-x-auto rounded-lg border border-secondary bg-secondary"
        label={translate('Topology graph')}
      >
        {/* Takes the scaled size, so the box fits the shrunk drawing. */}
        <div
          className="relative mx-auto w-[var(--graph-sw)] h-[var(--graph-sh)]"
          style={
            {
              '--graph-sw': `${layout.width * scale}px`,
              '--graph-sh': `${layout.height * scale}px`,
            } as CSSProperties
          }
        >
          <div
            className="absolute left-0 top-0 origin-top-left scale-[var(--graph-scale)] w-[var(--graph-w)] h-[var(--graph-h)]"
            data-testid="topology-graph"
            // A picture, unless its edges can be picked; its text version is
            // given as lists.
            role={onSelectEdge ? 'group' : 'img'}
            aria-label={translate('Topology graph')}
            aria-describedby={textId}
            style={
              {
                '--graph-w': `${layout.width}px`,
                '--graph-h': `${layout.height}px`,
                '--graph-scale': scale,
              } as CSSProperties
            }
          >
            <svg
              className="absolute inset-0 overflow-visible"
              width={layout.width}
              height={layout.height}
              // Hidden unless its edges can be opened: the cards and the text
              // description say the rest.
              aria-hidden={onSelectEdge ? undefined : true}
            >
              <defs>
                {EDGE_LOOKS.map((look) => (
                  <marker
                    key={look}
                    id={`topology-arrow-${look}`}
                    color={color(look)}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    // A fixed size: a selected edge is drawn thicker, its arrow
                    // is not.
                    markerUnits="userSpaceOnUse"
                    markerWidth="11"
                    markerHeight="11"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
                  </marker>
                ))}
              </defs>
              {layout.edges.map(({ edge, path }) => {
                const selected = edge.key === selectedEdge;
                const look = getEdgeLook(edge);
                return (
                  <g
                    key={edge.key}
                    className={cn(
                      edge.status === 'dismissed' && !selected && 'opacity-50',
                      onSelectEdge && 'cursor-pointer',
                    )}
                    color={
                      selected ? `var(${tokens.accentStrong})` : color(look)
                    }
                    data-testid="topology-edge"
                    data-state={edge.status}
                    data-look={look}
                    {...(onSelectEdge
                      ? {
                          role: 'button',
                          tabIndex: 0,
                          'aria-label': translate(
                            'Edit connection {connection}',
                            {
                              connection: edgeTitle(edge),
                            },
                          ),
                          onClick: () => onSelectEdge(edge.key),
                          onKeyDown: (event: ReactKeyboardEvent) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onSelectEdge(edge.key);
                            }
                          },
                        }
                      : {})}
                  >
                    <title>{edgeTitle(edge)}</title>
                    {onSelectEdge && (
                      <path
                        d={path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                      />
                    )}
                    <path
                      d={path}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={selected ? 3 : EDGE_WIDTH[look]}
                      strokeDasharray={EDGE_DASH[look]}
                      strokeLinecap={EDGE_CAP[look]}
                      markerEnd={`url(#topology-arrow-${look})`}
                    />
                  </g>
                );
              })}
            </svg>
            {layout.edges
              .filter(({ edge }) => edge.label)
              .map(({ edge, label }) => (
                <span
                  key={edge.key}
                  className={cn(
                    'pointer-events-none absolute left-[var(--x)] top-[var(--y)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-secondary bg-card px-1 text-xs leading-4 text-secondary',
                    edge.status === 'dismissed' && 'opacity-50',
                  )}
                  style={
                    {
                      '--x': `${label.x}px`,
                      '--y': `${label.y}px`,
                    } as CSSProperties
                  }
                  data-testid="topology-edge-label"
                >
                  {edge.label}
                </span>
              ))}
            {layout.nodes.map(({ node, x, y }) => (
              <Card
                key={node.key}
                bordered
                className={cn(
                  'absolute left-[var(--x)] top-[var(--y)] justify-center gap-1 px-3 w-[var(--node-w)] h-[var(--node-h)]',
                  // A shared component: drawn dashed, as it is owned elsewhere.
                  node.reference &&
                    (node.reference.broken
                      ? 'border-dashed border-danger'
                      : 'border-dashed border-brand'),
                  onSelectNode &&
                    'cursor-pointer hover:border-brand focus-visible:outline-2 focus-visible:outline-brand',
                )}
                style={
                  {
                    '--x': `${x}px`,
                    '--y': `${y}px`,
                    '--node-w': `${NODE_WIDTH}px`,
                    '--node-h': `${NODE_HEIGHT}px`,
                  } as CSSProperties
                }
                data-testid="topology-node"
                {...(onSelectNode
                  ? {
                      role: 'button',
                      tabIndex: 0,
                      'aria-label': translate('Edit {name}: {details}', {
                        name: node.name,
                        details: describeNode(node),
                      }),
                      onClick: () => onSelectNode(node.key),
                      onKeyDown: (event: ReactKeyboardEvent) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onSelectNode(node.key);
                        }
                      },
                    }
                  : {})}
                data-state={
                  node.reference
                    ? node.reference.broken
                      ? 'broken-reference'
                      : 'reference'
                    : undefined
                }
              >
                <div className="flex min-w-0 items-center gap-2">
                  <RoleIcon
                    role={node.role}
                    className="size-4 shrink-0 text-tertiary"
                  />
                  <Tooltip label={node.name} className="truncate">
                    <span
                      className="font-medium text-primary"
                      data-testid="topology-node-name"
                    >
                      {node.name}
                    </span>
                  </Tooltip>
                  {node.spof && (
                    <Badge
                      variant="warning"
                      size="sm"
                      tooltip={translate(
                        'One resource behind it: a single point of failure.',
                      )}
                      className="ms-auto shrink-0"
                      data-testid="spof-chip"
                    >
                      {translate('SPOF')}
                    </Badge>
                  )}
                </div>
                <div className="flex min-w-0 items-center gap-2 text-xs text-tertiary">
                  {node.role && (
                    <span className="shrink-0">{getRoleLabel(node.role)}</span>
                  )}
                  {node.count !== undefined && node.count !== null && (
                    <span className="shrink-0" data-testid="resource-count">
                      {formatResourceCount(node.count)}
                    </span>
                  )}
                  {node.reference &&
                    (node.reference.broken ? (
                      <Badge
                        variant="danger"
                        size="sm"
                        className="shrink-0"
                        data-testid="reference-chip"
                      >
                        {formatNodeReference(node.reference)}
                      </Badge>
                    ) : (
                      <Tooltip
                        label={formatNodeReference(node.reference)}
                        className="truncate"
                      >
                        <span
                          className="text-brand"
                          data-testid="reference-chip"
                        >
                          {formatNodeReference(node.reference)}
                        </span>
                      </Tooltip>
                    ))}
                  {node.volumes !== undefined && (
                    <Badge
                      variant="neutral"
                      size="sm"
                      className="shrink-0"
                      data-testid="volume-chip"
                    >
                      {formatVolumeChip(node.volumes)}
                    </Badge>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      </ScrollRegion>
      {fitScale < 1 && (
        <div className="mt-2 flex justify-end">
          <BaseButton
            variant="tertiary"
            size="sm"
            label={fit ? translate('Actual size') : translate('Fit to width')}
            onClick={() => setFit(!fit)}
          />
        </div>
      )}
      <TopologyTextList id={textId} text={text} className="sr-only" />
    </div>
  );
};
