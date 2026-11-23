import { describe, expect, it } from 'vitest';

import {
  foldVolumes,
  formatVolumeChip,
  getLayers,
  layoutGraph,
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
        { key: 'api', name: 'api', role: 'application', volumes: 3 },
        { key: 'db', name: 'db', role: 'database', volumes: 2 },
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
        { key: 'a', name: 'api', role: 'application', volumes: null },
      ]);
    });

    it('says how many, in the singular for one', () => {
      expect(formatVolumeChip(1)).toBe('+ 1 volume');
      expect(formatVolumeChip(4)).toBe('+ 4 volumes');
      expect(formatVolumeChip(null)).toBe('+ volumes');
    });
  });

  describe('layout', () => {
    it('wraps a wide layer into rows that fit the width', () => {
      const nodes = 'abcdefghij'.split('').map(node);
      const wide = layoutGraph(nodes, [], 5000);
      expect(new Set(wide.nodes.map((item) => item.row))).toEqual(new Set([0]));
      const narrow = layoutGraph(nodes, [], 3 * NODE_WIDTH + 2 * 40 + 32);
      expect(narrow.nodes.map((item) => item.row)).toEqual([
        0, 0, 0, 1, 1, 1, 2, 2, 2, 3,
      ]);
      expect(narrow.width).toBeLessThanOrEqual(3 * NODE_WIDTH + 2 * 40 + 32);
    });

    it('keeps a minimum of cards to a row and lets the drawing scroll', () => {
      const nodes = 'abcdef'.split('').map(node);
      const layout = layoutGraph(nodes, [], 2 * NODE_WIDTH, 4);
      expect(layout.nodes.map((item) => item.row)).toEqual([0, 0, 0, 0, 1, 1]);
      expect(layout.width).toBeGreaterThan(2 * NODE_WIDTH);
    });

    it('routes an edge down from its source to its target', () => {
      const layout = layoutGraph(
        [node('lb'), node('api')],
        [edge('lb', 'api', { port: 443 })],
        1000,
      );
      const [placed] = layout.edges;
      const [lb, api] = layout.nodes;
      expect(placed.path.startsWith(`M ${lb.x + NODE_WIDTH / 2} `)).toBe(true);
      expect(placed.path.endsWith(`${api.x + NODE_WIDTH / 2} ${api.y}`)).toBe(
        true,
      );
      expect(placed.label.y).toBeGreaterThan(lb.y);
      expect(placed.label.y).toBeLessThan(api.y);
    });

    it('leaves out edges whose ends are not drawn', () => {
      const layout = layoutGraph([node('a')], [edge('a', 'gone')], 1000);
      expect(layout.edges).toEqual([]);
    });
  });
});
