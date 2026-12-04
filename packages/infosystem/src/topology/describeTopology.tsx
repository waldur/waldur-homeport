import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { getRoleLabel } from '../utils';

import {
  EdgeLook,
  EdgeStatus,
  getDrawnEdges,
  getEdgeLook,
  getLayers,
  TopologyEdge,
  TopologyNode,
} from './graph';

const getStatusLabel = (status: EdgeStatus) =>
  ({
    confirmed: translate('confirmed'),
    pending: translate('suggested'),
    dismissed: translate('dismissed'),
  })[status];

/** The status as a word, a weak suggestion told apart. */
const getLookLabel = (look: EdgeLook) =>
  look === 'weak' ? translate('weak suggestion') : getStatusLabel(look);

export const getEdgeLabel = (edge: TopologyEdge) =>
  getLookLabel(getEdgeLook(edge));

const getCriticalityWord = (criticality: string | undefined) =>
  criticality === 'soft' ? translate('soft') : translate('hard');

/** "lb (Load balancer), shared from registry", for a reference. */
const describeReference = (name: string, node: TopologyNode) =>
  node.reference.broken
    ? translate('{component}, a broken reference', { component: name })
    : node.reference.infosystemName
      ? translate('{component}, shared from {infosystem}', {
          component: name,
          infosystem: node.reference.infosystemName,
        })
      : translate('{component}, shared from another infosystem', {
          component: name,
        });

/** "api (Application), with 4 volumes". */
const describeComponent = (node: TopologyNode) => {
  const role = node.role
    ? translate('{name} ({role})', {
        name: node.name,
        role: getRoleLabel(node.role),
      })
    : node.name;
  const name = node.reference ? describeReference(role, node) : role;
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
  return [link, getEdgeLabel(edge), getCriticalityWord(edge.criticality)].join(
    ', ',
  );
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

/** What the line styles of the graph mean, shown under it. */
export const getGraphLegend = () =>
  translate(
    'Solid arrows are confirmed dependencies; dashed ones are suggestions detected from security group rules; dotted ones are weak suggestions, from a rule that admits a whole range. Volumes are shown on the card of the machines they belong to; a card with a dashed border is a component shared from another infosystem.',
  );
