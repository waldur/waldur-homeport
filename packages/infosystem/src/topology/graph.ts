import { translate } from 'waldur-i18n-runtime';

/** A component shared from another infosystem, as its card tells it. */
export interface NodeReference {
  /** The owner infosystem; null when the user may not see it. */
  infosystemName: string | null;
  /** The component it used was deleted. */
  broken: boolean;
}

/** "from Population registry", or that it is broken, for a reference's card. */
export const formatNodeReference = (reference: NodeReference) =>
  reference.broken
    ? translate('Broken reference')
    : reference.infosystemName
      ? translate('from {infosystem}', {
          infosystem: reference.infosystemName,
        })
      : translate('from another infosystem');

/** A component as the topology graph draws it. */
export interface TopologyNode {
  key: string;
  name: string;
  role?: string;
  /** Volumes folded into the card, from "<name> volumes" components. */
  volumes?: number | null;
  /** Set for a reference to a component of another infosystem. */
  reference?: NodeReference;
  /** How many resources stand behind it; null when the user may not know. */
  count?: number | null;
  /** One resource behind a bound component: it fails with that one. */
  spof?: boolean;
}

export type EdgeStatus = 'confirmed' | 'pending' | 'dismissed';

/**
 * How an edge is drawn: by its status, except that a suggestion of low
 * confidence (from a rule admitting a whole range) is drawn as weak until
 * someone confirms it.
 */
export type EdgeLook = EdgeStatus | 'weak';

export const EDGE_LOOKS: EdgeLook[] = [
  'confirmed',
  'pending',
  'weak',
  'dismissed',
];

/** A connection between two components, by their keys. */
export interface TopologyEdge {
  key: string;
  from: string;
  to: string;
  port?: number | null;
  status: EdgeStatus;
  type?: string;
  /** "hard" or "soft". */
  criticality?: string;
  /** "high" or "low", for a detected edge. */
  confidence?: string;
}

export const getEdgeLook = (edge: TopologyEdge): EdgeLook =>
  edge.status === 'pending' && edge.confidence === 'low' ? 'weak' : edge.status;

/** What tells a component holding a machine's volumes apart. */
export interface VolumeCandidate {
  key: string;
  name: string;
  role?: string;
  /** The component whose machines' volumes it holds, when known. */
  volumesOf?: string;
  /** A reference is a card of its own, never anyone's volumes. */
  reference?: NodeReference;
}

/** A component before folding. */
export interface FoldableComponent extends VolumeCandidate {
  /** How many resources it holds; null when the user may not know. */
  count: number | null;
  spof?: boolean;
}

/** The name the import wizard gives the volumes of a machine component. */
const getVolumesName = (name: string) => translate('{name} volumes', { name });

/**
 * The components that only hold the volumes of one machine component, each
 * with the key of that machine: marked so by `volumesOf`, or, from the
 * import wizard, a component of role "other" named "<machine> volumes".
 * Those in `keep` (a component with a connection of its own, say) are left
 * as they are.
 */
export const findVolumeOwners = (
  components: VolumeCandidate[],
  keep: Set<string> = new Set(),
): Map<string, string> => {
  const byKey = new Map(components.map((c) => [c.key, c]));
  const byName = new Map(components.map((c) => [getVolumesName(c.name), c]));
  const owners = new Map<string, string>();
  for (const component of components) {
    if (keep.has(component.key) || component.reference) continue;
    const owner = component.volumesOf
      ? byKey.get(component.volumesOf)
      : component.role === 'other'
        ? byName.get(component.name)
        : undefined;
    if (owner && owner.key !== component.key && !owner.volumesOf) {
      owners.set(component.key, owner.key);
    }
  }
  return owners;
};

/**
 * Leaves out of the graph the components that only hold the volumes of one
 * machine component, and counts them on that component's card instead. One
 * with a connection of its own stays a card, so that no edge loses an end.
 */
export const foldVolumes = (
  components: FoldableComponent[],
  edges: TopologyEdge[],
): { nodes: TopologyNode[]; folded: Map<string, string> } => {
  const byKey = new Map(components.map((c) => [c.key, c]));
  const connected = new Set(
    edges
      .filter((edge) => edge.status !== 'dismissed')
      .flatMap((edge) => [edge.from, edge.to]),
  );
  const folded = findVolumeOwners(components, connected);
  const volumes = new Map<string, number | null>();
  for (const [key, owner] of folded) {
    const count = byKey.get(key).count;
    const before = volumes.get(owner);
    volumes.set(
      owner,
      count === null || before === null ? null : (before || 0) + count,
    );
  }
  return {
    nodes: components
      .filter((component) => !folded.has(component.key))
      .map(({ key, name, role, reference, count, spof }) => ({
        key,
        name,
        role,
        ...(reference ? { reference } : { count }),
        ...(spof ? { spof } : {}),
        ...(volumes.has(key) ? { volumes: volumes.get(key) } : {}),
      })),
    folded,
  };
};

/** "+ 1 volume", "+ 3 volumes", or "+ volumes" when the count is unknown. */
export const formatVolumeChip = (count: number | null) =>
  count === null
    ? translate('+ volumes')
    : count === 1
      ? translate('+ 1 volume')
      : translate('+ {count} volumes', { count });

/**
 * Layers for drawing: what nothing depends on comes first, the components
 * the others need last. Depth counts the depends-on connections not
 * dismissed, so the picture follows the suggestions too.
 */
export const getLayers = <T extends { key: string }>(
  nodes: T[],
  edges: TopologyEdge[],
): T[][] => {
  const next = new Map<string, string[]>();
  for (const edge of edges) {
    if ((edge.type || 'depends_on') !== 'depends_on') continue;
    if (edge.status === 'dismissed') continue;
    next.set(edge.from, [...(next.get(edge.from) || []), edge.to]);
  }
  const height = new Map<string, number>();
  const measure = (key: string, seen: Set<string>): number => {
    if (height.has(key)) return height.get(key);
    if (seen.has(key)) return 0;
    seen.add(key);
    const value = Math.max(
      0,
      ...(next.get(key) || []).map((target) => measure(target, seen) + 1),
    );
    seen.delete(key);
    height.set(key, value);
    return value;
  };
  nodes.forEach((node) => measure(node.key, new Set()));
  const top = Math.max(0, ...nodes.map((node) => height.get(node.key) || 0));
  const layers: T[][] = Array.from({ length: top + 1 }, () => []);
  for (const node of nodes) {
    layers[top - (height.get(node.key) || 0)].push(node);
  }
  return layers.filter((layer) => layer.length);
};

/** The edges that can be drawn: both ends are cards, and they differ. */
export const getDrawnEdges = (
  nodes: { key: string }[],
  edges: TopologyEdge[],
) => {
  const keys = new Set(nodes.map((node) => node.key));
  return edges.filter(
    (edge) => keys.has(edge.from) && keys.has(edge.to) && edge.from !== edge.to,
  );
};

/**
 * The connections between one pair of components, drawn as one edge: the
 * first one stands for them (its key opens it), the ports say the rest.
 */
export interface BundledEdge extends TopologyEdge {
  /** The keys of every connection in the bundle, the first one first. */
  keys: string[];
  /** ":22", ":22 ×2, :8080", or "×2" for several without a port. */
  label: string;
}

/** A bundle is as sure as its least sure connection that still counts. */
const bundleStatus = (edges: TopologyEdge[]) => {
  const live = edges.filter((edge) => edge.status !== 'dismissed');
  if (!live.length) return { status: 'dismissed' as EdgeStatus };
  const pending = live.filter((edge) => edge.status === 'pending');
  if (!pending.length) return { status: 'confirmed' as EdgeStatus };
  return {
    status: 'pending' as EdgeStatus,
    // Weak only when every suggestion in it is.
    confidence: pending.every((edge) => edge.confidence === 'low')
      ? 'low'
      : 'high',
  };
};

/** The ports of a bundle, each once, with how many connections use it. */
const formatBundleLabel = (edges: TopologyEdge[]) => {
  const counts = new Map<number, number>();
  let portless = 0;
  for (const edge of edges) {
    if (edge.port) counts.set(edge.port, (counts.get(edge.port) || 0) + 1);
    else portless += 1;
  }
  const parts = [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([port, count]) => (count > 1 ? `:${port} ×${count}` : `:${port}`));
  if (!parts.length && portless > 1) parts.push(`×${portless}`);
  return parts.join(', ');
};

/**
 * One edge per ordered pair of components and look, in the order first
 * seen: a confirmed connection and a suggestion between the same two stay
 * apart, so that each is drawn as what it is.
 */
const bundleEdges = (edges: TopologyEdge[]): BundledEdge[] => {
  const groups = new Map<string, TopologyEdge[]>();
  for (const edge of edges) {
    const key = `${edge.from}|${edge.to}|${getEdgeLook(edge)}`;
    groups.set(key, [...(groups.get(key) || []), edge]);
  }
  return [...groups.values()].map((group) => {
    const lead = group.find((edge) => edge.status !== 'dismissed') || group[0];
    return {
      ...lead,
      ...bundleStatus(group),
      key: lead.key,
      keys: group.map((edge) => edge.key),
      label: formatBundleLabel(group),
    };
  });
};

export const NODE_WIDTH = 216;
export const NODE_HEIGHT = 76;
/** The gap between levels: wider when the width allows, up to the most. */
const GAP_X = { min: 112, max: 220, export: 160 };
const GAP_Y = 28;
const PADDING = 20;
/** A level taller than this many cards continues in a column beside it. */
const MAX_PER_COLUMN = 5;
/** How far an arc over (or under) the cards between its ends clears them. */
const ARC_CLEARANCE = 22;
/** Arcs over the same cards are drawn apart by this much. */
const ARC_STEP = 16;

interface Point {
  x: number;
  y: number;
}

interface PlacedNode<T> extends Point {
  node: T;
  /** The column, left to right: the level, wrapped when tall. */
  column: number;
}

interface PlacedEdge {
  edge: BundledEdge;
  path: string;
  label: Point;
}

export interface GraphLayout<T> {
  width: number;
  height: number;
  nodes: PlacedNode<T>[];
  edges: PlacedEdge[];
}

/** Cubic Bézier through four points, and its point at t = ½. */
const curve = (a: Point, b: Point, c: Point, d: Point) => ({
  path: `M ${a.x} ${a.y} C ${b.x} ${b.y}, ${c.x} ${c.y}, ${d.x} ${d.y}`,
  label: {
    x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8,
    y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8,
  },
});

/**
 * Places the components left to right by level, what nothing depends on
 * first and what the others need last, each level a column of cards (a tall
 * one continues beside itself), ordered so that fewer edges cross. The gap
 * between columns grows with the width it is given, so that the drawing
 * uses it; given none (a file), a fixed gap.
 *
 * The connections between one pair are one edge. An edge to the next column
 * runs from the side of one card to the side of the other; one that skips
 * columns arcs over the cards between, one that goes back arcs under them,
 * and one within a column loops beside it.
 */
export const layoutGraph = <T extends { key: string }>(
  nodes: T[],
  edges: TopologyEdge[],
  availableWidth: number,
): GraphLayout<T> => {
  const visible = bundleEdges(getDrawnEdges(nodes, edges));
  const neighbours = new Map<string, string[]>();
  for (const edge of visible) {
    neighbours.set(edge.from, [...(neighbours.get(edge.from) || []), edge.to]);
    neighbours.set(edge.to, [...(neighbours.get(edge.to) || []), edge.from]);
  }
  // Each level ordered by where its neighbours to the left stand.
  const order = new Map<string, number>();
  const columns: T[][] = [];
  getLayers(nodes, visible).forEach((layer) => {
    const sorted = layer
      .map((node, index) => {
        const before = (neighbours.get(node.key) || [])
          .filter((key) => order.has(key))
          .map((key) => order.get(key));
        return {
          node,
          weight: before.length
            ? before.reduce((sum, value) => sum + value, 0) / before.length
            : Number.MAX_SAFE_INTEGER + index,
          index,
        };
      })
      .sort((a, b) => a.weight - b.weight || a.index - b.index)
      .map((item) => item.node);
    for (let start = 0; start < sorted.length; start += MAX_PER_COLUMN) {
      const column = sorted.slice(start, start + MAX_PER_COLUMN);
      column.forEach((node, index) =>
        order.set(node.key, index - (column.length - 1) / 2),
      );
      columns.push(column);
    }
  });

  const count = Math.max(1, columns.length);
  const gap =
    count === 1
      ? 0
      : availableWidth > 0
        ? Math.min(
            GAP_X.max,
            Math.max(
              GAP_X.min,
              (availableWidth - 8 - 2 * PADDING - count * NODE_WIDTH) /
                (count - 1),
            ),
          )
        : GAP_X.export;
  const columnHeight = (size: number) =>
    size * NODE_HEIGHT + (size - 1) * GAP_Y;
  const tallest = Math.max(1, ...columns.map((column) => column.length));

  // Place first at a provisional top; the arcs' room is added after.
  const placed = new Map<string, PlacedNode<T>>();
  columns.forEach((column, columnIndex) => {
    const offset = (columnHeight(tallest) - columnHeight(column.length)) / 2;
    column.forEach((node, index) =>
      placed.set(node.key, {
        node,
        column: columnIndex,
        x: PADDING + columnIndex * (NODE_WIDTH + gap),
        y: offset + index * (NODE_HEIGHT + GAP_Y),
      }),
    );
  });

  type Side = 'left' | 'right' | 'top' | 'bottom';
  type Route = 'next' | 'over' | 'under' | 'loop';
  const routes = visible.map((edge) => {
    const from = placed.get(edge.from);
    const to = placed.get(edge.to);
    const step = to.column - from.column;
    const route: Route =
      step === 1 ? 'next' : step > 1 ? 'over' : step < 0 ? 'under' : 'loop';
    const sides: [Side, Side] =
      route === 'next'
        ? ['right', 'left']
        : route === 'over'
          ? ['top', 'top']
          : route === 'under'
            ? ['bottom', 'bottom']
            : ['right', 'right'];
    return { edge, from, to, route, sides };
  });

  // Ends along one side of a card, spread out and ordered by the other end.
  const slots = new Map<string, string[]>();
  const slotKey = (key: string, side: Side) => `${key}|${side}`;
  for (const { edge, from, to, sides } of routes) {
    for (const [node, side, other] of [
      [from, sides[0], to],
      [to, sides[1], from],
    ] as const) {
      const key = slotKey(node.node.key, side);
      const along = side === 'left' || side === 'right' ? other.y : other.x;
      slots.set(key, [...(slots.get(key) || []), `${edge.key}|${along}`]);
    }
  }
  slots.forEach((list, key) =>
    slots.set(
      key,
      [...list].sort(
        (a, b) => Number(a.split('|').pop()) - Number(b.split('|').pop()),
      ),
    ),
  );
  const anchor = (node: PlacedNode<T>, side: Side, edgeKey: string): Point => {
    const list = slots.get(slotKey(node.node.key, side));
    const index = list.findIndex((item) => item.startsWith(`${edgeKey}|`));
    const shift = index - (list.length - 1) / 2;
    if (side === 'left' || side === 'right') {
      const step = Math.min(14, (NODE_HEIGHT - 16) / Math.max(1, list.length));
      return {
        x: side === 'left' ? node.x : node.x + NODE_WIDTH,
        y: node.y + NODE_HEIGHT / 2 + shift * step,
      };
    }
    const step = Math.min(24, (NODE_WIDTH - 32) / Math.max(1, list.length));
    return {
      x: node.x + NODE_WIDTH / 2 + shift * step,
      y: side === 'top' ? node.y : node.y + NODE_HEIGHT,
    };
  };

  // How high an arc over the columns between its ends must reach, and how
  // low one under them: each arc a step further than those it covers.
  const between = (a: number, b: number) =>
    [...placed.values()].filter(
      (item) => item.column > Math.min(a, b) && item.column < Math.max(a, b),
    );
  const arcs = routes
    .filter(({ route }) => route === 'over' || route === 'under')
    .sort(
      (a, b) =>
        Math.abs(a.to.column - a.from.column) -
        Math.abs(b.to.column - b.from.column),
    );
  const reach = new Map<string, number>();
  arcs.forEach((arc, index) => {
    const span = [arc.from, arc.to, ...between(arc.from.column, arc.to.column)];
    const nested = arcs
      .slice(0, index)
      .filter(
        (other) =>
          other.route === arc.route &&
          Math.min(other.from.column, other.to.column) >=
            Math.min(arc.from.column, arc.to.column) &&
          Math.max(other.from.column, other.to.column) <=
            Math.max(arc.from.column, arc.to.column),
      ).length;
    reach.set(
      arc.edge.key,
      arc.route === 'over'
        ? Math.min(...span.map((item) => item.y)) -
            ARC_CLEARANCE -
            nested * ARC_STEP
        : Math.max(...span.map((item) => item.y + NODE_HEIGHT)) +
            ARC_CLEARANCE +
            nested * ARC_STEP,
    );
  });
  const top = Math.min(0, ...[...reach.values()]) - 10;
  const bottom = Math.max(columnHeight(tallest), ...[...reach.values()]) + 10;
  const shiftY = PADDING - top;
  placed.forEach((item) => (item.y += shiftY));
  reach.forEach((value, key) => reach.set(key, value + shiftY));

  const loopRoom = routes.some(({ route }) => route === 'loop') ? 48 : 0;
  const placedEdges = routes.map(({ edge, from, to, route, sides }) => {
    const a = anchor(from, sides[0], edge.key);
    const d = anchor(to, sides[1], edge.key);
    if (route === 'next') {
      const bend = (d.x - a.x) / 2;
      return {
        edge,
        ...curve(a, { x: a.x + bend, y: a.y }, { x: d.x - bend, y: d.y }, d),
      };
    }
    if (route === 'loop') {
      const out = 40;
      return {
        edge,
        ...curve(a, { x: a.x + out, y: a.y }, { x: d.x + out, y: d.y }, d),
      };
    }
    // The curve reaches three quarters of the way to its control points.
    const level = reach.get(edge.key);
    const control = (y: number) => y + ((level - y) * 4) / 3;
    return {
      edge,
      ...curve(a, { x: a.x, y: control(a.y) }, { x: d.x, y: control(d.y) }, d),
    };
  });
  return {
    width: 2 * PADDING + count * NODE_WIDTH + (count - 1) * gap + loopRoom,
    height: bottom - top + 2 * PADDING,
    nodes: [...placed.values()],
    edges: placedEdges,
  };
};
