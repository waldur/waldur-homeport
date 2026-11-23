import { FC } from 'react';

import { translate } from '@/i18n';

import { getRoleLabel } from '../utils';

import {
  EdgeStatus,
  getDrawnEdges,
  getLayers,
  TopologyEdge,
  TopologyNode,
} from './graph';

export const getStatusLabel = (status: EdgeStatus) =>
  ({
    confirmed: translate('confirmed'),
    pending: translate('suggested'),
    dismissed: translate('dismissed'),
  })[status];

const getCriticalityWord = (criticality: string | undefined) =>
  criticality === 'soft' ? translate('soft') : translate('hard');

/** "api (Application), with 4 volumes". */
const describeComponent = (node: TopologyNode) => {
  const name = node.role
    ? translate('{name} ({role})', {
        name: node.name,
        role: getRoleLabel(node.role),
      })
    : node.name;
  if (node.volumes === undefined) return name;
  if (node.volumes === null)
    return translate('{component}, with its volumes', { component: name });
  return node.volumes === 1
    ? translate('{component}, with 1 volume', { component: name })
    : translate('{component}, with {count} volumes', {
        component: name,
        count: node.volumes,
      });
};

/** "api depends on db on port 5432, confirmed, hard". */
const describeConnection = (edge: TopologyEdge, names: Map<string, string>) => {
  const from = names.get(edge.from);
  const to = names.get(edge.to);
  const connects = edge.type === 'connects_to';
  const link = edge.port
    ? connects
      ? translate('{from} connects to {to} on port {port}', {
          from,
          to,
          port: edge.port,
        })
      : translate('{from} depends on {to} on port {port}', {
          from,
          to,
          port: edge.port,
        })
    : connects
      ? translate('{from} connects to {to}', { from, to })
      : translate('{from} depends on {to}', { from, to });
  return [
    link,
    getStatusLabel(edge.status),
    getCriticalityWord(edge.criticality),
  ].join(', ');
};

export interface TopologyText {
  /** The components of each layer, those nothing depends on first. */
  layers: string[];
  /** One sentence per connection drawn. */
  connections: string[];
}

/**
 * The graph in words: its components layer by layer, as the graph stacks
 * them, then every connection it draws. It is what a screen reader gets
 * instead of the picture.
 */
export const describeTopology = (
  nodes: TopologyNode[],
  edges: TopologyEdge[],
): TopologyText => {
  const drawn = getDrawnEdges(nodes, edges);
  const names = new Map(nodes.map((node) => [node.key, node.name]));
  return {
    layers: getLayers(nodes, drawn).map((layer, index) =>
      translate('Layer {number}: {components}.', {
        number: index + 1,
        components: layer.map(describeComponent).join('; '),
      }),
    ),
    connections: drawn.map((edge) => `${describeConnection(edge, names)}.`),
  };
};

/**
 * The components and connections, as two lists, each named by a heading
 * inside the box: a description pointing here reads the headings and the
 * items, where a list's aria-label would stand in for its items.
 */
export const TopologyTextList: FC<{
  text: TopologyText;
  id: string;
  className?: string;
}> = ({ text, id, className }) => (
  <div id={id} className={className} data-testid="topology-text">
    <p id={`${id}-layers`}>{translate('Components by layer')}</p>
    <ol aria-labelledby={`${id}-layers`}>
      {text.layers.map((layer) => (
        <li key={layer}>{layer}</li>
      ))}
    </ol>
    {text.connections.length ? (
      <>
        <p id={`${id}-connections`}>{translate('Connections')}</p>
        <ul aria-labelledby={`${id}-connections`}>
          {text.connections.map((connection, index) => (
            <li key={index}>{connection}</li>
          ))}
        </ul>
      </>
    ) : null}
  </div>
);
