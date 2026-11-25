import { downloadPng, downloadSvg } from '@/core/diagram/exportSvg';
import { DiagramPalette, lightDiagramPalette } from '@/core/diagram/palette';
import { translate } from '@/i18n';

import { formatResourceCount } from '../plural';
import { getRoleLabel } from '../utils';

import { getEdgeLabel } from './describeTopology';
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
} from './graph';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The role that paints each kind of edge, as on screen. */
export const edgeColorRole = (
  look: EdgeLook,
): keyof Pick<DiagramPalette, 'accent' | 'warning' | 'muted'> =>
  (
    ({
      confirmed: 'accent',
      pending: 'warning',
      weak: 'warning',
      dismissed: 'muted',
    }) as const
  )[look];

/**
 * Solid when confirmed, dashed when suggested, dotted (round dots) when the
 * suggestion is weak, and short dashes, faint, when dismissed.
 */
export const EDGE_DASH: Record<EdgeLook, string | undefined> = {
  confirmed: undefined,
  pending: '6 4',
  weak: '0.5 4.5',
  dismissed: '2 4',
};

/** Round caps turn the weak edge's short dashes into dots. */
export const EDGE_CAP: Record<EdgeLook, 'round' | undefined> = {
  confirmed: undefined,
  pending: undefined,
  weak: 'round',
  dismissed: undefined,
};

/** A weak edge's dots are drawn a little heavier, so that they read. */
export const EDGE_WIDTH: Record<EdgeLook, number> = {
  confirmed: 1.75,
  pending: 1.75,
  weak: 2.5,
  dismissed: 1.75,
};

// The file carries its own colours, resolved here and only here, so it
// looks the same wherever it is opened.
const exportStyle = (p: DiagramPalette) => `
.tg-bg { fill: ${p.backgroundAlt}; }
.tg-card { fill: ${p.boxFill}; stroke: ${p.boxStroke}; stroke-width: 1; }
.tg-card-reference { stroke: ${p.accent}; stroke-dasharray: 5 3; }
.tg-card-broken { stroke: ${p.warning}; stroke-dasharray: 5 3; }
.tg-name { fill: ${p.text}; font: 600 13px sans-serif; }
.tg-role { fill: ${p.body}; font: 11px sans-serif; }
.tg-chip { fill: ${p.backgroundAlt}; stroke: ${p.line}; }
.tg-chip-text { fill: ${p.body}; font: 600 10px sans-serif; }
.tg-port { fill: ${p.boxFill}; stroke: ${p.line}; }
.tg-port-text { fill: ${p.body}; font: 11px sans-serif; }
.tg-edge { fill: none; stroke-width: 1.75; }
${EDGE_LOOKS.map(
  (look) =>
    `.tg-edge-${look} { stroke: ${p[edgeColorRole(look)]}; }\n` +
    `.tg-arrow-${look} { fill: ${p[edgeColorRole(look)]}; }`,
).join('\n')}
.tg-edge-dismissed, .tg-port-dismissed { opacity: 0.5; }
.tg-edge-weak { stroke-width: ${EDGE_WIDTH.weak}; }
`;

const truncate = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

const element = (
  name: string,
  attributes: Record<string, string | number | undefined>,
  text?: string,
) => {
  const node = document.createElementNS(SVG_NS, name);
  Object.entries(attributes).forEach(([key, value]) => {
    if (value !== undefined) node.setAttribute(key, String(value));
  });
  if (text !== undefined) node.textContent = text;
  return node;
};

/**
 * The topology as a standalone drawing, in the light theme: the cards, the
 * edges and their ports, laid out as on screen but not wrapped to a
 * screen's width.
 */
export const buildTopologySvg = (
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  title: string,
  palette: DiagramPalette = lightDiagramPalette(),
): SVGSVGElement => {
  const layout = layoutGraph(nodes, edges, 0);
  const svg = element('svg', {
    viewBox: `0 0 ${layout.width} ${layout.height}`,
    role: 'img',
    'aria-label': title,
  }) as SVGSVGElement;
  svg.appendChild(element('title', {}, title));
  svg.appendChild(element('style', {}, exportStyle(palette)));
  const defs = element('defs', {});
  for (const look of EDGE_LOOKS) {
    const marker = element('marker', {
      id: `tg-arrow-${look}`,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerUnits: 'userSpaceOnUse',
      markerWidth: 11,
      markerHeight: 11,
      orient: 'auto-start-reverse',
    });
    marker.appendChild(
      element('path', {
        d: 'M 0 0 L 10 5 L 0 10 z',
        class: `tg-arrow-${look}`,
      }),
    );
    defs.appendChild(marker);
  }
  svg.appendChild(defs);
  svg.appendChild(
    element('rect', {
      class: 'tg-bg',
      width: layout.width,
      height: layout.height,
    }),
  );
  for (const { edge, path } of layout.edges) {
    const look = getEdgeLook(edge);
    svg.appendChild(
      element('path', {
        d: path,
        class: `tg-edge tg-edge-${look}`,
        'stroke-dasharray': EDGE_DASH[look],
        'stroke-linecap': EDGE_CAP[look],
        'marker-end': `url(#tg-arrow-${look})`,
      }),
    );
  }
  for (const { edge, label } of layout.edges) {
    if (!edge.label) continue;
    const text = edge.label;
    const width = text.length * 6.5 + 8;
    const group = element('g', {
      class: edge.status === 'dismissed' ? 'tg-port-dismissed' : undefined,
    });
    group.appendChild(
      element('rect', {
        class: 'tg-port',
        x: label.x - width / 2,
        y: label.y - 8,
        width,
        height: 16,
        rx: 8,
      }),
    );
    group.appendChild(
      element(
        'text',
        {
          class: 'tg-port-text',
          x: label.x,
          y: label.y + 4,
          'text-anchor': 'middle',
        },
        text,
      ),
    );
    group.appendChild(element('title', {}, `${text} (${getEdgeLabel(edge)})`));
    svg.appendChild(group);
  }
  for (const { node, x, y } of layout.nodes) {
    const group = element('g', { transform: `translate(${x} ${y})` });
    group.appendChild(
      element('rect', {
        class: node.reference
          ? `tg-card ${node.reference.broken ? 'tg-card-broken' : 'tg-card-reference'}`
          : 'tg-card',
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        rx: 8,
      }),
    );
    group.appendChild(
      element(
        'text',
        {
          class: 'tg-name',
          x: 12,
          y:
            node.role || node.volumes !== undefined || node.reference ? 31 : 43,
        },
        truncate(node.name, 26),
      ),
    );
    const second = [
      node.role ? getRoleLabel(node.role) : '',
      node.count !== undefined && node.count !== null
        ? formatResourceCount(node.count)
        : '',
      node.spof ? translate('SPOF') : '',
      node.reference ? formatNodeReference(node.reference) : '',
    ].filter(Boolean);
    if (second.length) {
      group.appendChild(
        element(
          'text',
          { class: 'tg-role', x: 12, y: 51 },
          truncate(
            second.join(' · '),
            node.volumes !== undefined ? 18 : node.reference ? 30 : 32,
          ),
        ),
      );
    }
    if (node.volumes !== undefined) {
      const chip = formatVolumeChip(node.volumes);
      const width = chip.length * 6 + 12;
      group.appendChild(
        element('rect', {
          class: 'tg-chip',
          x: NODE_WIDTH - 12 - width,
          y: 40,
          width,
          height: 16,
          rx: 8,
        }),
      );
      group.appendChild(
        element(
          'text',
          {
            class: 'tg-chip-text',
            x: NODE_WIDTH - 12 - width / 2,
            y: 51.5,
            'text-anchor': 'middle',
          },
          chip,
        ),
      );
    }
    svg.appendChild(group);
  }
  return svg;
};

/** Saves the topology as `<name>-topology.svg`. */
export const downloadTopologySvg = (
  name: string,
  nodes: TopologyNode[],
  edges: TopologyEdge[],
) =>
  downloadSvg(
    buildTopologySvg(nodes, edges, translate('Topology of {name}', { name })),
    `${name}-topology`,
  );

/** Saves the topology as `<name>-topology.png`, at twice its size. */
export const downloadTopologyPng = (
  name: string,
  nodes: TopologyNode[],
  edges: TopologyEdge[],
) =>
  downloadPng(
    buildTopologySvg(nodes, edges, translate('Topology of {name}', { name })),
    `${name}-topology`,
  );
