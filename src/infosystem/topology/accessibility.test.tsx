import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { saveFile } from '../../../packages/ui/src/saveFile';

import { describeTopology } from './describeTopology';
import { buildTopologySvg, downloadTopologySvg } from './exportTopology';
import { TopologyEdge, TopologyNode } from './graph';
import { TopologyGraph } from './TopologyGraph';

// The SVG export lives in waldur-ui and saves through its own module.
vi.mock('../../../packages/ui/src/saveFile', () => ({ saveFile: vi.fn() }));

const NODES: TopologyNode[] = [
  { key: 'lb', name: 'eservice-lb', role: 'load-balancer' },
  { key: 'api', name: 'eservice-api', role: 'application', volumes: 4 },
  { key: 'db', name: 'eservice-db', role: 'database', volumes: null },
  { key: 'mon', name: 'monitor' },
];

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
  criticality: 'hard',
  ...change,
});

const EDGES: TopologyEdge[] = [
  edge('lb', 'api', { port: 443 }),
  edge('api', 'db', { port: 5432 }),
  edge('mon', 'db', {
    port: 9187,
    status: 'pending',
    type: 'connects_to',
    criticality: 'soft',
  }),
];

describe('describeTopology', () => {
  it('lists the components layer by layer, volumes included', () => {
    const { layers } = describeTopology(NODES, EDGES);
    expect(layers).toEqual([
      'Layer 1: eservice-lb (Load balancer).',
      'Layer 2: eservice-api (Application), with 4 volumes.',
      // A connects-to connection does not stack its source above.
      'Layer 3: eservice-db (Database), with its volumes; monitor.',
    ]);
  });

  it('says each connection: type, port, status and criticality', () => {
    const { connections } = describeTopology(NODES, [
      ...EDGES,
      edge('lb', 'db', { status: 'dismissed' }),
      // An end the user may not see is not drawn, nor said.
      edge('api', 'hidden'),
    ]);
    expect(connections).toEqual([
      'eservice-lb depends on eservice-api on port 443, confirmed, hard.',
      'eservice-api depends on eservice-db on port 5432, confirmed, hard.',
      'monitor connects to eservice-db on port 9187, suggested, soft.',
      'eservice-lb depends on eservice-db, dismissed, hard.',
    ]);
  });

  it('counts a single volume in the singular', () => {
    const { layers } = describeTopology(
      [{ key: 'a', name: 'vm', role: 'application', volumes: 1 }],
      [],
    );
    expect(layers).toEqual(['Layer 1: vm (Application), with 1 volume.']);
  });
});

describe('TopologyGraph for assistive technology', () => {
  it('scrolls from the keyboard and says the graph in words', () => {
    renderWithProviders(<TopologyGraph nodes={NODES} edges={EDGES} />);
    const region = screen.getByRole('region', { name: 'Topology graph' });
    expect(region).toHaveAttribute('tabindex', '0');

    const text = screen.getByTestId('topology-text');
    // The drawing points at its text version.
    const graph = screen.getByRole('img', { name: 'Topology graph' });
    expect(graph).toHaveAttribute('aria-describedby', text.id);
    expect(region).toContainElement(graph);

    const layers = within(text).getByRole('list', {
      name: 'Components by layer',
    });
    expect(within(layers).getAllByRole('listitem')).toHaveLength(3);
    expect(layers).toHaveTextContent(
      'eservice-api (Application), with 4 volumes',
    );
    const connections = within(text).getByRole('list', {
      name: 'Connections',
    });
    expect(connections).toHaveTextContent(
      'eservice-api depends on eservice-db on port 5432, confirmed, hard.',
    );

    // Hidden from sight, never from a screen reader.
    expect(text).toHaveClass('sr-only');
  });

  it('is a group when its edges can be picked', () => {
    renderWithProviders(
      <TopologyGraph nodes={NODES} edges={EDGES} onSelectEdge={vi.fn()} />,
    );
    expect(
      screen.getByRole('group', { name: 'Topology graph' }),
    ).toHaveAttribute(
      'aria-describedby',
      screen.getByTestId('topology-text').id,
    );
  });
});

describe('topology SVG export', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--color-blue-500');
    vi.mocked(saveFile).mockClear();
  });

  it('carries its own resolved colours and every card and edge', () => {
    // Stands in for the token's value, which the test page does not load.
    document.documentElement.style.setProperty(
      '--color-blue-500',
      'resolved-accent',
    );
    const source = buildTopologySvg(
      NODES,
      EDGES,
      'Topology of E-service',
    ).outerHTML;
    const count = (pattern: RegExp) => source.match(pattern)?.length ?? 0;
    expect(source).toContain('.tg-edge-confirmed { stroke: resolved-accent; }');
    expect(source).not.toContain('var(');
    expect(source).toContain('<title>Topology of E-service</title>');
    expect(count(/class="tg-card"/g)).toBe(4);
    expect(count(/class="tg-edge tg-edge-/g)).toBe(3);
    expect(source).toMatch(
      /class="tg-edge tg-edge-pending" stroke-dasharray="6 4"/,
    );
    expect(source).toContain('>+ 4 volumes</text>');
    expect(source).toContain('>+ volumes</text>');
  });

  it('saves a standalone file named after the infosystem', async () => {
    downloadTopologySvg('E-service', NODES, EDGES);
    const [blob, name] = vi.mocked(saveFile).mock.calls[0] as [Blob, string];
    expect(name).toBe('E-service-topology.svg');
    expect(blob.type).toBe('image/svg+xml;charset=utf-8');
    // jsdom's serializer writes the namespace twice, which a browser's does
    // not, so the file is checked as text here and parsed in the browser.
    const source = await blob.text();
    expect(source).toMatch(/^<svg [^>]*width="\d+"[^>]*height="\d+"/);
    expect(source).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(source).toContain('<style>');
    expect(source).not.toContain('var(');
    expect(source).toContain('eservice-api');
  });
});

describe('weak edges', () => {
  const WEAK = [
    ...EDGES,
    edge('lb', 'db', { port: 5432, status: 'pending', confidence: 'low' }),
  ];

  it('are said to be weak in the description', () => {
    const { connections } = describeTopology(NODES, WEAK);
    expect(connections).toContain(
      'eservice-lb depends on eservice-db on port 5432, weak suggestion, hard.',
    );
    // A suggestion detection is sure of is not.
    expect(connections).toContain(
      'monitor connects to eservice-db on port 9187, suggested, soft.',
    );
  });

  it('are drawn dotted, apart from dashed suggestions', () => {
    renderWithProviders(<TopologyGraph nodes={NODES} edges={WEAK} />);
    const edges = screen.getAllByTestId('topology-edge');
    expect(edges.map((item) => item.getAttribute('data-look'))).toEqual([
      'confirmed',
      'confirmed',
      'pending',
      'weak',
    ]);
    expect(within(edges[3]).getByText(/weak suggestion/)).toBeInTheDocument();
  });

  it('are drawn dotted in the export too', () => {
    const source = buildTopologySvg(NODES, WEAK, 'Topology').outerHTML;
    expect(source).toMatch(
      /class="tg-edge tg-edge-weak" stroke-dasharray="0.5 4.5" stroke-linecap="round" marker-end="url\(#tg-arrow-weak\)"/,
    );
    expect(source).toContain('.tg-edge-weak { stroke-width: 2.5; }');
    expect(source).toContain(':5432 (weak suggestion)');
  });

  it('are drawn as confirmed once someone confirms them', () => {
    const confirmed = edge('lb', 'db', { confidence: 'low' });
    const source = buildTopologySvg(NODES, [confirmed], 'T').outerHTML;
    expect(source).toContain('class="tg-edge tg-edge-confirmed"');
  });
});

describe('shared components in the topology', () => {
  const SHARED: TopologyNode[] = [
    { key: 'web', name: 'web', role: 'application' },
    {
      key: 'lb',
      name: 'shared lb',
      role: 'load-balancer',
      reference: { infosystemName: 'Population registry', broken: false },
    },
    {
      key: 'mq',
      name: 'old queue',
      role: 'queue',
      reference: { infosystemName: null, broken: true },
    },
  ];
  const LINKS = [edge('lb', 'web', { port: 8080 })];

  it('says where a shared card comes from, and which is broken', () => {
    const { layers } = describeTopology(SHARED, LINKS);
    expect(layers).toEqual([
      'Layer 1: shared lb (Load balancer), shared from Population registry.',
      'Layer 2: web (Application); old queue (Queue), a broken reference.',
    ]);
  });

  it('draws shared cards dashed, with their owner or the break', () => {
    renderWithProviders(<TopologyGraph nodes={SHARED} edges={LINKS} />);
    const nodes = screen.getAllByTestId('topology-node');
    const byName = (name: string) =>
      nodes.find((node) => node.textContent.startsWith(name));
    expect(byName('shared lb')).toHaveAttribute('data-state', 'reference');
    expect(byName('shared lb')).toHaveTextContent('from Population registry');
    expect(byName('old queue')).toHaveAttribute(
      'data-state',
      'broken-reference',
    );
    expect(byName('old queue')).toHaveTextContent('Broken reference');
    expect(byName('web')).not.toHaveAttribute('data-state');
  });

  it('marks them in the export too', () => {
    const source = buildTopologySvg(SHARED, LINKS, 'Topology').outerHTML;
    expect(source).toContain('class="tg-card tg-card-reference"');
    expect(source).toContain('class="tg-card tg-card-broken"');
    // Cut to the card's width.
    expect(source).toContain('>Load balancer · from Populati…</text>');
  });
});
