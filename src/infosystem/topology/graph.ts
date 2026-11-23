import { translate } from '@/i18n';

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
      .map(({ key, name, role, reference }) => ({
        key,
        name,
        role,
        ...(reference ? { reference } : {}),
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

export const NODE_WIDTH = 216;
export const NODE_HEIGHT = 64;
const GAP_X = 40;
const GAP_Y = 80;
const PADDING = 16;
/** Room under the last row for an edge between two cards of one row. */
const LOOP_ROOM = 40;

interface Point {
  x: number;
  y: number;
}

interface PlacedNode<T> extends Point {
  node: T;
  row: number;
}

interface PlacedEdge {
  edge: TopologyEdge;
  path: string;
  label: Point;
}

export interface GraphLayout<T> {
  width: number;
  height: number;
  nodes: PlacedNode<T>[];
  edges: PlacedEdge[];
}

const rowWidth = (count: number) => count * NODE_WIDTH + (count - 1) * GAP_X;

/** Cubic Bézier through four points, and its point at t = ½. */
const curve = (a: Point, b: Point, c: Point, d: Point) => ({
  path: `M ${a.x} ${a.y} C ${b.x} ${b.y}, ${c.x} ${c.y}, ${d.x} ${d.y}`,
  label: {
    x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8,
    y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8,
  },
});

/**
 * Places the cards in layers, a layer wrapped into rows of what fits the
 * width, but never fewer than `minPerRow` to a row (wider than the width,
 * the drawing scrolls), each row centred; then routes every edge from the side of one card
 * that faces the other. Edges that leave or reach the same side of a card
 * are spread along it, so that two connections on different ports do not
 * draw over each other.
 */
export const layoutGraph = <T extends { key: string }>(
  nodes: T[],
  edges: TopologyEdge[],
  availableWidth: number,
  minPerRow = 1,
): GraphLayout<T> => {
  const perRow = Math.max(
    1,
    minPerRow,
    Math.floor((availableWidth - 2 * PADDING + GAP_X) / (NODE_WIDTH + GAP_X)),
  );
  const visible = getDrawnEdges(nodes, edges);
  const neighbours = new Map<string, string[]>();
  for (const edge of visible) {
    neighbours.set(edge.from, [...(neighbours.get(edge.from) || []), edge.to]);
    neighbours.set(edge.to, [...(neighbours.get(edge.to) || []), edge.from]);
  }
  // Each layer ordered by where its neighbours above it stand, so that
  // fewer edges cross.
  const order = new Map<string, number>();
  const rows: T[][] = [];
  getLayers(nodes, visible).forEach((layer) => {
    const placed = layer
      .map((node, index) => {
        const above = (neighbours.get(node.key) || [])
          .filter((key) => order.has(key))
          .map((key) => order.get(key));
        return {
          node,
          weight: above.length
            ? above.reduce((sum, value) => sum + value, 0) / above.length
            : Number.MAX_SAFE_INTEGER + index,
          index,
        };
      })
      .sort((a, b) => a.weight - b.weight || a.index - b.index)
      .map((item) => item.node);
    for (let start = 0; start < placed.length; start += perRow) {
      const row = placed.slice(start, start + perRow);
      row.forEach((node, index) =>
        order.set(node.key, index - (row.length - 1) / 2),
      );
      rows.push(row);
    }
  });
  const widest = Math.max(1, ...rows.map((row) => row.length));
  const width = rowWidth(widest) + 2 * PADDING;
  const placed = new Map<string, PlacedNode<T>>();
  rows.forEach((row, rowIndex) => {
    const offset = PADDING + (rowWidth(widest) - rowWidth(row.length)) / 2;
    row.forEach((node, index) =>
      placed.set(node.key, {
        node,
        row: rowIndex,
        x: offset + index * (NODE_WIDTH + GAP_X),
        y: PADDING + rowIndex * (NODE_HEIGHT + GAP_Y),
      }),
    );
  });

  // Which side of a card each end of an edge sits on.
  type Side = 'top' | 'bottom';
  const ends = visible.map((edge) => {
    const from = placed.get(edge.from);
    const to = placed.get(edge.to);
    const down = to.row > from.row;
    const up = to.row < from.row;
    const fromSide: Side = up ? 'top' : 'bottom';
    const toSide: Side = down ? 'top' : 'bottom';
    return { edge, from, to, fromSide, toSide };
  });
  const slots = new Map<string, string[]>();
  const slotKey = (key: string, side: Side) => `${key}|${side}`;
  for (const end of ends) {
    for (const [node, side, other] of [
      [end.from, end.fromSide, end.to],
      [end.to, end.toSide, end.from],
    ] as const) {
      const key = slotKey(node.node.key, side);
      slots.set(key, [...(slots.get(key) || []), `${end.edge.key}|${other.x}`]);
    }
  }
  // Ends along a side ordered by where the other card is.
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
    const step = Math.min(24, (NODE_WIDTH - 32) / Math.max(1, list.length));
    return {
      x: node.x + NODE_WIDTH / 2 + (index - (list.length - 1) / 2) * step,
      y: side === 'top' ? node.y : node.y + NODE_HEIGHT,
    };
  };
  // Room under the cards only when an edge loops below a row.
  const loops = ends.some(({ from, to }) => from.row === to.row);
  const height =
    rows.length * (NODE_HEIGHT + GAP_Y) -
    GAP_Y +
    2 * PADDING +
    (loops ? LOOP_ROOM : 0);
  const placedEdges = ends.map(({ edge, from, to, fromSide, toSide }) => {
    const a = anchor(from, fromSide, edge.key);
    const d = anchor(to, toSide, edge.key);
    if (from.row === to.row) {
      const dip = LOOP_ROOM + 8;
      return {
        edge,
        ...curve(a, { x: a.x, y: a.y + dip }, { x: d.x, y: d.y + dip }, d),
      };
    }
    const bend = (d.y - a.y) / 2;
    return {
      edge,
      ...curve(a, { x: a.x, y: a.y + bend }, { x: d.x, y: d.y - bend }, d),
    };
  });
  return { width, height, nodes: [...placed.values()], edges: placedEdges };
};
