import {
  CSSProperties,
  FC,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Badge, cn } from 'waldur-ui';

import { translate } from '@/i18n';

import { getRoleLabel } from '../utils';

import {
  EdgeStatus,
  formatVolumeChip,
  layoutGraph,
  NODE_HEIGHT,
  NODE_WIDTH,
  TopologyEdge,
  TopologyNode,
} from './graph';

/** Stroke of each kind of edge, and the class its arrowhead takes. */
const EDGE_STYLES: Record<EdgeStatus, { className: string; dash?: string }> = {
  confirmed: { className: 'text-brand' },
  pending: { className: 'text-warning', dash: '6 4' },
  dismissed: { className: 'text-quaternary opacity-50', dash: '2 4' },
};

const getStatusLabel = (status: EdgeStatus) =>
  ({
    confirmed: translate('confirmed'),
    pending: translate('suggested'),
    dismissed: translate('dismissed'),
  })[status];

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
  /** For the edge's label and tooltip. */
  describeEdge?(edge: TopologyEdge): string;
}

/**
 * The components of an infosystem as cards in layers, those nothing depends
 * on at the top, with an arrow for each connection: solid when confirmed,
 * dashed when only suggested. Drawn from the width it is given; on a phone
 * the list of connections beside it carries the same facts, so the graph is
 * left out there.
 */
export const TopologyGraph: FC<TopologyGraphProps> = ({
  nodes,
  edges,
  dismissed = 'hidden',
  selectedEdge,
  onSelectEdge,
  describeEdge,
}) => {
  const [ref, width] = useWidth();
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

  return (
    <div
      ref={ref}
      className="hidden sm:block overflow-x-auto rounded-lg border border-secondary bg-secondary"
      data-testid="topology-graph"
      role="group"
      aria-label={translate('Topology graph')}
    >
      <div
        className="relative mx-auto w-[var(--graph-w)] h-[var(--graph-h)]"
        style={
          {
            '--graph-w': `${layout.width}px`,
            '--graph-h': `${layout.height}px`,
          } as CSSProperties
        }
      >
        <svg
          className="absolute inset-0 overflow-visible"
          width={layout.width}
          height={layout.height}
          aria-hidden
        >
          <defs>
            {(Object.keys(EDGE_STYLES) as EdgeStatus[]).map((status) => (
              <marker
                key={status}
                id={`topology-arrow-${status}`}
                className={EDGE_STYLES[status].className}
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
            const style = EDGE_STYLES[edge.status];
            const selected = edge.key === selectedEdge;
            return (
              <g
                key={edge.key}
                className={cn(
                  selected ? 'text-brand' : style.className,
                  onSelectEdge && 'cursor-pointer',
                )}
                data-testid="topology-edge"
                data-state={edge.status}
                onClick={
                  onSelectEdge ? () => onSelectEdge(edge.key) : undefined
                }
              >
                <title>{`${describe(edge)} (${getStatusLabel(edge.status)})`}</title>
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
                  strokeWidth={selected ? 3 : 1.75}
                  strokeDasharray={style.dash}
                  markerEnd={`url(#topology-arrow-${edge.status})`}
                />
              </g>
            );
          })}
        </svg>
        {layout.edges
          .filter(({ edge }) => edge.port)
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
              {`:${edge.port}`}
            </span>
          ))}
        {layout.nodes.map(({ node, x, y }) => (
          <div
            key={node.key}
            className="absolute left-[var(--x)] top-[var(--y)] flex flex-col justify-center gap-1 rounded-lg border border-secondary bg-card px-3 shadow-xs w-[var(--node-w)] h-[var(--node-h)]"
            style={
              {
                '--x': `${x}px`,
                '--y': `${y}px`,
                '--node-w': `${NODE_WIDTH}px`,
                '--node-h': `${NODE_HEIGHT}px`,
              } as CSSProperties
            }
            data-testid="topology-node"
          >
            <div
              className="truncate font-medium text-primary"
              title={node.name}
            >
              {node.name}
            </div>
            <div className="flex items-center gap-2 text-xs text-tertiary">
              {node.role && (
                <span className="truncate">{getRoleLabel(node.role)}</span>
              )}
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
          </div>
        ))}
      </div>
    </div>
  );
};
