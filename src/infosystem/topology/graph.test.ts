import { describe, expect, it } from 'vitest';

import {
  foldVolumes,
  formatVolumeChip,
  getLayers,
  layoutGraph,
  NODE_HEIGHT,
  NODE_WIDTH,
  TopologyEdge,
} from './graph';

const edge = (
  from: string,
  to: string,
  change: Partial<TopologyEdge> = {},
): TopologyEdge => ({
  key: `${from}>${to}`,
  from,
  to,
  port: null,
  status: 'confirmed',
  type: 'depends_on',
  ...change,
});

const node = (key: string) => ({ key });

describe('topology graph', () => {
  it('lays out what nothing depends on first', () => {
    const layers = getLayers(
      [node('db'), node('api'), node('lb')],
      [edge('lb', 'api', { status: 'pending' }), edge('api', 'db')],
    );
    expect(layers.map((layer) => layer.map((c) => c.key))).toEqual([
      ['lb'],
      ['api'],
      ['db'],
    ]);
  });

  it('ignores dismissed and connects-to edges for the depth', () => {
    const layers = getLayers(
      [node('a'), node('b'), node('c')],
      [
        edge('a', 'b', { status: 'dismissed' }),
        edge('b', 'c', { type: 'connects_to' }),
      ],
    );
    expect(layers.map((layer) => layer.map((c) => c.key))).toEqual([
      ['a', 'b', 'c'],
    ]);
  });

  describe('volumes', () => {
    const components = [
      { key: 'api', name: 'api', role: 'application', count: 2 },
      { key: 'db', name: 'db', role: 'database', count: 1 },
      // From the import wizard: it knows whose volumes they are.
      {
        key: 'v-db',
        name: 'db volumes',
        role: 'other',
        count: 2,
        volumesOf: 'db',
      },
      // From the API: only the name tells.
      { key: 'c-9', name: 'api volumes', role: 'other', count: 3 },
    ];

    it('folds a machine’s volumes into a chip on its card', () => {
      const { nodes, folded } = foldVolumes(components, [edge('api', 'db')]);
      expect(nodes).toEqual([
        { key: 'api', name: 'api', role: 'application', count: 2, volumes: 3 },
        { key: 'db', name: 'db', role: 'database', count: 1, volumes: 2 },
      ]);
      expect(folded).toEqual(
        new Map([
          ['v-db', 'db'],
          ['c-9', 'api'],
        ]),
      );
    });

    it('keeps a volume component with a connection of its own as a card', () => {
      const { nodes } = foldVolumes(components, [edge('api', 'c-9')]);
      expect(nodes.map((item) => item.key)).toEqual(['api', 'db', 'c-9']);
      expect(nodes[0].volumes).toBeUndefined();
      // A dismissed connection does not count.
      const again = foldVolumes(components, [
        edge('api', 'c-9', { status: 'dismissed' }),
      ]);
      expect(again.nodes.map((item) => item.key)).toEqual(['api', 'db']);
    });

    it('does not fold a component that only looks like volumes', () => {
      const { nodes } = foldVolumes(
        [
          { key: 'a', name: 'api', role: 'application', count: 1 },
          // Not "other": a real component someone named so.
          { key: 'b', name: 'api volumes', role: 'database', count: 1 },
          // Nobody named "web".
          { key: 'c', name: 'web volumes', role: 'other', count: 1 },
        ],
        [],
      );
      expect(nodes.map((item) => item.key)).toEqual(['a', 'b', 'c']);
    });

    it('counts unknown when the user may not see how many there are', () => {
      const { nodes } = foldVolumes(
        [
          { key: 'a', name: 'api', role: 'application', count: 1 },
          { key: 'b', name: 'api volumes', role: 'other', count: null },
        ],
        [],
      );
      expect(nodes).toEqual([
        {
          key: 'a',
          name: 'api',
          role: 'application',
          count: 1,
          volumes: null,
        },
      ]);
    });

    it('says how many, in the singular for one', () => {
      expect(formatVolumeChip(1)).toBe('+ 1 volume');
      expect(formatVolumeChip(4)).toBe('+ 4 volumes');
      expect(formatVolumeChip(null)).toBe('+ volumes');
    });
  });

  describe('layout', () => {
    it('lays the levels out left to right, a tall one in two columns', () => {
      const nodes = 'abcdefg'.split('').map(node);
      const layout = layoutGraph(nodes, [], 5000);
      // Seven unconnected cards: five, then two beside them.
      expect(layout.nodes.map((item) => item.column)).toEqual([
        0, 0, 0, 0, 0, 1, 1,
      ]);
    });

    it('spreads the levels over the width it is given, within bounds', () => {
      const nodes = [node('a'), node('b')];
      const edges = [edge('a', 'b')];
      const narrow = layoutGraph(nodes, edges, 500);
      const wide = layoutGraph(nodes, edges, 1400);
      const gap = (layout) =>
        layout.nodes[1].x - layout.nodes[0].x - NODE_WIDTH;
      expect(gap(narrow)).toBe(112);
      expect(gap(wide)).toBe(220);
      expect(wide.width).toBeLessThanOrEqual(1400);
    });

    it('routes an edge from the side of its source to the side of its target', () => {
      const layout = layoutGraph(
        [node('lb'), node('api')],
        [edge('lb', 'api', { port: 443 })],
        1000,
      );
      const [placed] = layout.edges;
      const [lb, api] = layout.nodes;
      expect(placed.path.startsWith(`M ${lb.x + NODE_WIDTH} `)).toBe(true);
      expect(placed.path).toContain(`${api.x} ${api.y + NODE_HEIGHT / 2}`);
      expect(placed.label.x).toBeGreaterThan(lb.x + NODE_WIDTH);
      expect(placed.label.x).toBeLessThan(api.x);
      expect(placed.edge.label).toBe(':443');
    });

    it('arcs an edge over the cards it skips', () => {
      const layout = layoutGraph(
        [node('bastion'), node('web'), node('app')],
        [
          edge('bastion', 'web', { port: 22 }),
          edge('web', 'app', { port: 8080 }),
          edge('bastion', 'app', { port: 22 }),
        ],
        1400,
      );
      const web = layout.nodes.find((item) => item.node.key === 'web');
      const skip = layout.edges.find(
        (item) => item.edge.from === 'bastion' && item.edge.to === 'app',
      );
      expect(skip.label.y).toBeLessThan(web.y);
    });

    it('draws the connections between one pair as one edge, ports counted', () => {
      const layout = layoutGraph(
        [node('web'), node('app')],
        [
          edge('web', 'app', { key: 'e1', port: 8080 }),
          edge('web', 'app', { key: 'e2', port: 8080 }),
          edge('web', 'app', { key: 'e3', port: 22 }),
          // A suggestion stays an edge of its own, drawn as one.
          edge('web', 'app', { key: 'e4', port: 443, status: 'pending' }),
        ],
        1000,
      );
      expect(layout.edges).toHaveLength(2);
      const [{ edge: bundle }, { edge: suggestion }] = layout.edges;
      expect(bundle.keys).toEqual(['e1', 'e2', 'e3']);
      expect(bundle.key).toBe('e1');
      expect(bundle.label).toBe(':22, :8080 ×2');
      expect(suggestion.status).toBe('pending');
      expect(suggestion.label).toBe(':443');
    });

    it('leaves out edges whose ends are not drawn', () => {
      const layout = layoutGraph([node('a')], [edge('a', 'gone')], 1000);
      expect(layout.edges).toEqual([]);
    });
  });
});
