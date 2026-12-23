import type {
  TopologyNodeTypeEnum,
  TopologyEdgeKindEnum,
} from 'waldur-js-client';

export type TopologyNodeType = TopologyNodeTypeEnum;

export type TopologyEdgeKind = TopologyEdgeKindEnum;

export interface TopologyNode {
  id: string;
  type: TopologyNodeType;
  name: string;
  uuid: string | null;
  attrs: Record<string, unknown>;
}

export interface TopologyEdge {
  source: string;
  target: string;
  kind: TopologyEdgeKind;
}

export interface TopologyGraph {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
}
