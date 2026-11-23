import { dump } from 'js-yaml';
import type {
  ComponentRoleEnum,
  DetectedDependency,
  Discovery,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import { translate } from '@/i18n';

import { getRoleOptions } from '../utils';

/** What a resource is, for grouping the scope step. */
export type ResourceKind = 'vm' | 'kubernetes' | 'volume' | 'other';

export const RESOURCE_KINDS: ResourceKind[] = [
  'vm',
  'kubernetes',
  'volume',
  'other',
];

export const getKindTitle = (kind: ResourceKind) =>
  ({
    vm: translate('Virtual machines'),
    kubernetes: translate('Kubernetes clusters'),
    volume: translate('Volumes'),
    other: translate('Other resources'),
  })[kind];

interface DraftResource {
  uuid: string;
  name: string;
}

export interface DraftComponent {
  key: string;
  name: string;
  role: ComponentRoleEnum;
  /** `{type: 'manual'}`, or a resource selector with a name glob. */
  selector: Record<string, unknown>;
  offeringName?: string;
  resources: DraftResource[];
  /** Set once the component is saved in the draft infosystem. */
  uuid?: string;
  /** Resources a saved manual component is bound to already. */
  bound?: string[];
}

export type ConnectionStatus = 'pending' | 'confirmed' | 'dismissed';
export type DependencyType = 'depends_on' | 'connects_to';
export type Criticality = 'hard' | 'soft';

export interface DraftConnection {
  key: string;
  /** Component keys. */
  from: string;
  to: string;
  port: number | null;
  protocol: string;
  origin: 'detected' | 'user';
  status: ConnectionStatus;
  type: DependencyType;
  criticality: Criticality;
  detail?: Record<string, unknown>;
  /** Set once the dependency is saved in the draft infosystem. */
  uuid?: string;
}

export interface WizardDraft {
  name: string;
  customerUuid?: string;
  customerName?: string;
  projectUuid?: string;
  projectName?: string;
  /** Resources chosen by hand. */
  selected: string[];
  /** Resources added with a chosen one, then taken out by hand. */
  excluded: string[];
  components: DraftComponent[];
  /** The resources the components were suggested for. */
  componentsFor?: string;
  connections: DraftConnection[];
  /** The components the connections were detected for. */
  connectionsFor?: string;
  /** Set once the draft is saved. */
  infosystemUuid?: string;
}

export const emptyDraft = (
  customerUuid?: string,
  customerName?: string,
): WizardDraft => ({
  name: '',
  customerUuid,
  customerName,
  selected: [],
  excluded: [],
  components: [],
  connections: [],
});

/** UUIDs come dashed from some fields and as bare hex from others. */
export const normalizeUuid = (value: unknown) =>
  typeof value === 'string' ? value.replace(/-/g, '').toLowerCase() : '';

const metadataOf = (resource: Resource) =>
  (resource.backend_metadata || {}) as unknown as Record<string, unknown>;

export const getResourceKind = (resource: Resource): ResourceKind => {
  const type = (resource.offering_type || '').toLowerCase();
  const text = [type, resource.category_title, resource.offering_name]
    .join(' ')
    .toLowerCase();
  if (/volume|disk/.test(type)) return 'volume';
  if (/rancher|kubernetes|k8s/.test(text)) return 'kubernetes';
  if (/instance|virtualmachine|droplet|\bvm\b/.test(type)) return 'vm';
  if (/virtual machine|\bvms?\b/.test(text)) return 'vm';
  if (metadataOf(resource).instance_uuid) return 'volume';
  return 'other';
};

const formatMemory = (mebibytes: number) =>
  mebibytes >= 1024
    ? translate('{size} GB', { size: Math.round(mebibytes / 1024) })
    : translate('{size} MB', { size: mebibytes });

/**
 * The few facts that tell resources apart in a list: size or flavor, the
 * addresses of a machine, the machine a volume is attached to.
 */
export const getResourceFacts = (resource: Resource): string[] => {
  const metadata = metadataOf(resource);
  const limits = (resource.limits || {}) as Record<string, number>;
  const facts: string[] = [];
  const kind = getResourceKind(resource);
  if (kind === 'vm') {
    if (metadata.flavor_name) facts.push(String(metadata.flavor_name));
    else if (limits.cores)
      facts.push(translate('{count} vCPU', { count: limits.cores }));
    if (!metadata.flavor_name && limits.ram)
      facts.push(formatMemory(limits.ram));
    const ips = metadata.internal_ips;
    if (Array.isArray(ips) && ips.length) facts.push(ips.join(', '));
  } else if (kind === 'volume') {
    const size = Number(metadata.size || limits.size || 0);
    if (size) facts.push(formatMemory(size));
    if (metadata.instance_name)
      facts.push(
        translate('attached to {name}', {
          name: String(metadata.instance_name),
        }),
      );
  } else if (resource.plan_name) {
    facts.push(resource.plan_name);
  }
  return facts;
};

/**
 * The resources that come with the chosen ones: the volumes attached to a
 * chosen machine (named in the volume's backend metadata) and the children
 * of a chosen resource.
 */
const getAutoIncluded = (
  resources: Resource[],
  selected: string[],
  held: Set<string>,
): Resource[] => {
  const chosen = new Set(selected.map(normalizeUuid));
  const scopes = new Set(
    resources
      .filter((resource) => chosen.has(normalizeUuid(resource.uuid)))
      .map((resource) => normalizeUuid(resource.resource_uuid))
      .filter(Boolean),
  );
  return resources.filter((resource) => {
    const uuid = normalizeUuid(resource.uuid);
    if (chosen.has(uuid) || held.has(uuid)) return false;
    const instance = normalizeUuid(metadataOf(resource).instance_uuid);
    return (
      (instance && scopes.has(instance)) ||
      chosen.has(normalizeUuid(resource.parent_uuid))
    );
  });
};

export const getHeldMap = (held: HeldResource[] | undefined) =>
  new Map((held || []).map((row) => [normalizeUuid(row.uuid), row]));

/** Every resource the infosystem will hold: the chosen and their companions. */
export const getChosenResources = (
  draft: WizardDraft,
  resources: Resource[],
  held: Set<string>,
) => {
  const selected = new Set(draft.selected.map(normalizeUuid));
  const excluded = new Set(draft.excluded.map(normalizeUuid));
  const auto = getAutoIncluded(resources, draft.selected, held).filter(
    (resource) => !excluded.has(normalizeUuid(resource.uuid)),
  );
  return {
    manual: resources.filter((resource) =>
      selected.has(normalizeUuid(resource.uuid)),
    ),
    auto,
  };
};

const toRole = (role: string): ComponentRoleEnum =>
  getRoleOptions().some((option) => option.value === role)
    ? (role as ComponentRoleEnum)
    : 'other';

const uniqueName = (name: string, used: Set<string>) => {
  let candidate = name;
  for (let n = 2; used.has(candidate); n++) candidate = `${name} ${n}`;
  used.add(candidate);
  return candidate;
};

/**
 * Components from discovery's suggestions. The volumes that came with a
 * machine are not components of their own: they join one "<name> volumes"
 * component beside the component of their machines, bound by hand.
 */
export const buildComponents = (
  discovery: Discovery | undefined,
  auto: Resource[],
  resources: Resource[],
): DraftComponent[] => {
  const autoUuids = new Set(
    auto.map((resource) => normalizeUuid(resource.uuid)),
  );
  const used = new Set<string>();
  const components: DraftComponent[] = [];
  const componentOfResource = new Map<string, DraftComponent>();
  (discovery?.suggestions || []).forEach((suggestion, index) => {
    const members = suggestion.resources.filter(
      (resource) => !autoUuids.has(normalizeUuid(resource.uuid)),
    );
    if (!members.length) return;
    const changed = members.length !== suggestion.resources.length;
    const component: DraftComponent = {
      key: `s${index}`,
      name: uniqueName(suggestion.name, used),
      role: toRole(suggestion.role),
      selector: changed ? { type: 'manual' } : suggestion.selector,
      offeringName: suggestion.offering_name,
      resources: members.map(({ uuid, name }) => ({ uuid, name })),
    };
    components.push(component);
    members.forEach((resource) =>
      componentOfResource.set(normalizeUuid(resource.uuid), component),
    );
  });
  // The machine each volume came with, by the machine's scope.
  const byScope = new Map(
    resources
      .filter((resource) => resource.resource_uuid)
      .map((resource) => [normalizeUuid(resource.resource_uuid), resource]),
  );
  const volumesOf = new Map<string, DraftComponent>();
  for (const resource of auto) {
    const metadata = metadataOf(resource);
    const machine =
      byScope.get(normalizeUuid(metadata.instance_uuid)) ||
      resources.find(
        (candidate) =>
          normalizeUuid(candidate.uuid) === normalizeUuid(resource.parent_uuid),
      );
    const owner = machine
      ? componentOfResource.get(normalizeUuid(machine.uuid))
      : undefined;
    const ownerKey = owner?.key || 'none';
    let group = volumesOf.get(ownerKey);
    if (!group) {
      group = {
        key: `v-${ownerKey}`,
        name: uniqueName(
          owner
            ? translate('{name} volumes', { name: owner.name })
            : translate('volumes'),
          used,
        ),
        role: 'other',
        selector: { type: 'manual' },
        resources: [],
      };
      volumesOf.set(ownerKey, group);
      components.push(group);
    }
    group.resources.push({ uuid: resource.uuid, name: resource.name });
  }
  return components;
};

export const isManualSelector = (component: DraftComponent) =>
  component.selector?.type !== 'resource';

export const describeSelector = (component: DraftComponent) => {
  if (isManualSelector(component)) {
    return translate('Manual: {names}', {
      names: component.resources.map((resource) => resource.name).join(', '),
    });
  }
  const glob = component.selector.name_glob as string | undefined;
  return glob
    ? translate('Name matches {glob} on {offering}', {
        glob,
        offering: component.offeringName || '',
      })
    : translate('Every resource of {offering}', {
        offering: component.offeringName || '',
      });
};

/** One component made of several: the first one's name and role, bound by hand. */
export const mergeComponents = (
  components: DraftComponent[],
  keys: string[],
): DraftComponent[] => {
  const chosen = components.filter((component) => keys.includes(component.key));
  if (chosen.length < 2) return components;
  const [first] = chosen;
  const merged: DraftComponent = {
    ...first,
    selector: { type: 'manual' },
    resources: chosen.flatMap((component) => component.resources),
  };
  return components
    .filter((component) => component === first || !keys.includes(component.key))
    .map((component) => (component === first ? merged : component));
};

/** One component per resource, each bound by hand. */
export const splitComponent = (
  components: DraftComponent[],
  key: string,
): DraftComponent[] =>
  components.flatMap((component) =>
    component.key === key && component.resources.length > 1
      ? component.resources.map((resource, index) => ({
          ...component,
          key: `${component.key}.${index}`,
          name: resource.name,
          selector: { type: 'manual' },
          resources: [resource],
        }))
      : [component],
  );

export const getComponentNameErrors = (components: DraftComponent[]) => {
  const seen = new Set<string>();
  const errors: Record<string, string> = {};
  for (const component of components) {
    const name = component.name.trim();
    if (!name) errors[component.key] = translate('Give the component a name.');
    else if (seen.has(name))
      errors[component.key] = translate('Another component has this name.');
    seen.add(name);
  }
  return errors;
};

export const getConnectionKey = (
  from: string,
  to: string,
  port: number | null,
) => `${from}>${to}:${port ?? ''}`;

/**
 * Connections from detection, keeping what the user decided about those
 * found before, and the connections they added by hand.
 */
export const mergeDetected = (
  detected: DetectedDependency[],
  keyOfName: Map<string, string>,
  previous: DraftConnection[],
  componentKeys: Set<string>,
): DraftConnection[] => {
  const before = new Map(
    previous.map((connection) => [connection.key, connection]),
  );
  const result: DraftConnection[] = [];
  for (const edge of detected) {
    const from = keyOfName.get(edge.from_component);
    const to = keyOfName.get(edge.to_component);
    if (!from || !to) continue;
    const key = getConnectionKey(from, to, edge.port);
    const kept = before.get(key);
    result.push(
      kept || {
        key,
        from,
        to,
        port: edge.port,
        protocol: edge.protocol,
        origin: 'detected',
        status: 'pending',
        type: edge.type === 'connects_to' ? 'connects_to' : 'depends_on',
        criticality: edge.criticality === 'soft' ? 'soft' : 'hard',
        detail: edge.detail,
      },
    );
  }
  const found = new Set(result.map((connection) => connection.key));
  for (const connection of previous) {
    if (
      connection.origin === 'user' &&
      !found.has(connection.key) &&
      componentKeys.has(connection.from) &&
      componentKeys.has(connection.to)
    ) {
      result.push(connection);
    }
  }
  return result;
};

const blocking = (connection: DraftConnection) =>
  connection.type === 'depends_on' && connection.status === 'confirmed';

/**
 * The cycle of confirmed depends-on connections, as component keys
 * [a, b, …, a], or null. The backend refuses such a cycle too.
 */
export const findCycle = (connections: DraftConnection[]): string[] | null => {
  const next = new Map<string, string[]>();
  for (const connection of connections.filter(blocking)) {
    next.set(connection.from, [
      ...(next.get(connection.from) || []),
      connection.to,
    ]);
  }
  const state = new Map<string, 'open' | 'done'>();
  const path: string[] = [];
  const visit = (node: string): string[] | null => {
    state.set(node, 'open');
    path.push(node);
    for (const target of next.get(node) || []) {
      if (state.get(target) === 'open') {
        return [...path.slice(path.indexOf(target)), target];
      }
      if (!state.has(target)) {
        const found = visit(target);
        if (found) return found;
      }
    }
    path.pop();
    state.set(node, 'done');
    return null;
  };
  for (const node of next.keys()) {
    if (!state.has(node)) {
      const found = visit(node);
      if (found) return found;
    }
  }
  return null;
};

/**
 * Layers for drawing: what nothing depends on comes first, the components
 * the others need last. Depth counts the depends-on connections not
 * dismissed, so the picture follows the suggestions too.
 */
export const getLayers = (
  components: DraftComponent[],
  connections: DraftConnection[],
): DraftComponent[][] => {
  const next = new Map<string, string[]>();
  for (const connection of connections) {
    if (connection.type !== 'depends_on' || connection.status === 'dismissed')
      continue;
    next.set(connection.from, [
      ...(next.get(connection.from) || []),
      connection.to,
    ]);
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
  components.forEach((component) => measure(component.key, new Set()));
  const top = Math.max(0, ...height.values());
  const layers: DraftComponent[][] = Array.from({ length: top + 1 }, () => []);
  for (const component of components) {
    layers[top - (height.get(component.key) || 0)].push(component);
  }
  return layers.filter((layer) => layer.length);
};

export const countConnections = (connections: DraftConnection[]) => ({
  total: connections.length,
  confirmed: connections.filter((c) => c.status === 'confirmed').length,
  dismissed: connections.filter((c) => c.status === 'dismissed').length,
  pending: connections.filter((c) => c.status === 'pending').length,
});

/** What will be created, as a document to read before creating it. */
const toManifest = (draft: WizardDraft) => {
  const nameOf = new Map(
    draft.components.map((component) => [component.key, component.name]),
  );
  return {
    infosystem: {
      name: draft.name,
      organization: draft.customerName || draft.customerUuid,
      ...(draft.projectName ? { project: draft.projectName } : {}),
    },
    components: draft.components.map((component) => ({
      name: component.name,
      role: component.role,
      selector: isManualSelector(component)
        ? { type: 'manual' }
        : component.selector,
      resources: component.resources.map((resource) => resource.name),
    })),
    dependencies: draft.connections
      .filter((connection) => connection.status === 'confirmed')
      .map((connection) => ({
        from: nameOf.get(connection.from),
        to: nameOf.get(connection.to),
        ...(connection.port ? { port: connection.port } : {}),
        ...(connection.protocol ? { protocol: connection.protocol } : {}),
        type: connection.type,
        criticality: connection.criticality,
      })),
  };
};

export const toManifestYaml = (draft: WizardDraft) =>
  dump(toManifest(draft), { noRefs: true, lineWidth: 100 });
