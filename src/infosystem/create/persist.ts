import {
  Dependency,
  infosystemComponentsBind,
  infosystemComponentsCreate,
  infosystemComponentsPartialUpdate,
  infosystemDependenciesCreate,
  infosystemDependenciesDestroy,
  infosystemDependenciesList,
  infosystemDependenciesPartialUpdate,
  infosystemsCreate,
  infosystemsDetectDependencies,
  infosystemsPartialUpdate,
} from 'waldur-js-client';

import { translate } from '@/i18n';

import {
  DraftComponent,
  DraftConnection,
  isManualSelector,
  WizardDraft,
} from './model';

export interface SaveResult {
  key: string;
  part: 'infosystem' | 'component' | 'dependency';
  label: string;
  status: 'done' | 'failed' | 'skipped';
  error?: unknown;
  /** Resources a component could not be bound to, by name. */
  unbound?: string[];
}

export interface SaveOutcome {
  draft: WizardDraft;
  results: SaveResult[];
  ok: boolean;
}

const saveInfosystem = async (draft: WizardDraft, activate: boolean) => {
  const state = activate ? undefined : 'draft';
  if (draft.infosystemUuid) {
    await infosystemsPartialUpdate({
      path: { uuid: draft.infosystemUuid },
      body: { name: draft.name, project: draft.projectUuid || null, state },
    });
    return draft.infosystemUuid;
  }
  const { data } = await infosystemsCreate({
    body: {
      name: draft.name,
      customer: draft.customerUuid,
      project: draft.projectUuid || null,
      // Active only once everything else is in: a partial failure leaves a
      // draft to finish.
      state: 'draft',
    },
  });
  return data.uuid;
};

const saveComponent = async (
  component: DraftComponent,
  infosystemUuid: string,
  result: SaveResult,
): Promise<DraftComponent> => {
  let saved = component;
  if (component.uuid) {
    await infosystemComponentsPartialUpdate({
      path: { uuid: component.uuid },
      body: { name: component.name.trim(), role: component.role },
    });
  } else {
    const manual = isManualSelector(component);
    const { data } = await infosystemComponentsCreate({
      body: {
        infosystem: infosystemUuid,
        name: component.name.trim(),
        role: component.role,
        kind: 'bound',
        selector: manual ? { type: 'manual' } : component.selector,
        expected_min: component.resources.length,
        expected_max: component.resources.length,
      },
    });
    saved = { ...component, uuid: data.uuid, bound: manual ? [] : undefined };
  }
  if (saved.bound) {
    const bound = [...saved.bound];
    const unbound: string[] = [];
    for (const resource of saved.resources) {
      if (bound.includes(resource.uuid)) continue;
      try {
        await infosystemComponentsBind({
          path: { uuid: saved.uuid },
          body: { resource: resource.uuid },
        });
        bound.push(resource.uuid);
      } catch (error) {
        unbound.push(resource.name);
        result.error = result.error || error;
      }
    }
    saved = { ...saved, bound };
    if (unbound.length) {
      result.status = 'failed';
      result.unbound = unbound;
    }
  }
  return saved;
};

const endsKey = (from: string, to: string, port: number | null) =>
  `${from}|${to}|${port ?? ''}`;

/**
 * The dependencies stored for the infosystem. When the draft has detected
 * connections, detection runs on the saved infosystem first, so that those
 * are stored by the server as detected, with the path and rules they were
 * found by, rather than as connections a user drew. Detection failing is not
 * an error: the confirmed ones are then saved as the user's own.
 */
const loadStored = async (
  infosystemUuid: string,
  connections: DraftConnection[],
): Promise<Dependency[]> => {
  if (connections.some((connection) => connection.origin === 'detected')) {
    try {
      await infosystemsDetectDependencies({ path: { uuid: infosystemUuid } });
    } catch {
      // Saved below as the user's own.
    }
  }
  const { data } = await infosystemDependenciesList({
    query: { infosystem_uuid: infosystemUuid, page_size: 300 },
  });
  return data;
};

const findStored = (
  connection: DraftConnection,
  uuidOf: Map<string, string>,
  stored: Dependency[],
) =>
  connection.uuid
    ? stored.find((dependency) => dependency.uuid === connection.uuid)
    : stored.find(
        (dependency) =>
          endsKey(
            dependency.from_component,
            dependency.to_component,
            dependency.port,
          ) ===
          endsKey(
            uuidOf.get(connection.from),
            uuidOf.get(connection.to),
            connection.port,
          ),
      );

/**
 * Brings the stored dependency in line with the connection. A detected one
 * the server stored is confirmed or dismissed in place, keeping its detail;
 * one that is not stored yet is created as the user's own. A user's one no
 * longer confirmed is deleted.
 */
const saveConnection = async (
  connection: DraftConnection,
  uuidOf: Map<string, string>,
  stored: Dependency[],
): Promise<DraftConnection> => {
  const existing = findStored(connection, uuidOf, stored);
  if (connection.status !== 'confirmed') {
    if (!existing) return { ...connection, uuid: undefined };
    if (existing.origin === 'detected') {
      const dismissed = connection.status === 'dismissed';
      if (existing.confirmed || existing.dismissed !== dismissed) {
        await infosystemDependenciesPartialUpdate({
          path: { uuid: existing.uuid },
          body: { confirmed: false, dismissed },
        });
      }
      return { ...connection, uuid: existing.uuid };
    }
    await infosystemDependenciesDestroy({ path: { uuid: existing.uuid } });
    return { ...connection, uuid: undefined };
  }
  if (existing) {
    await infosystemDependenciesPartialUpdate({
      path: { uuid: existing.uuid },
      body: {
        type: connection.type,
        criticality: connection.criticality,
        confirmed: true,
        dismissed: false,
      },
    });
    return { ...connection, uuid: existing.uuid };
  }
  const { data } = await infosystemDependenciesCreate({
    body: {
      from_component: uuidOf.get(connection.from),
      to_component: uuidOf.get(connection.to),
      port: connection.port,
      protocol: connection.protocol || null,
      type: connection.type,
      criticality: connection.criticality,
      confirmed: true,
    },
  });
  return { ...connection, uuid: data.uuid };
};

/**
 * Saves the infosystem, then its components, then the confirmed
 * dependencies, one at a time. A failure is recorded and the rest go on, so
 * that everything that can be saved is; what is already saved is updated,
 * not created again. With `activate`, the infosystem becomes active once
 * every part is saved, and stays a draft otherwise.
 */
export const saveInfosystemDraft = async (
  draft: WizardDraft,
  activate: boolean,
  onProgress?: (results: SaveResult[]) => void,
): Promise<SaveOutcome> => {
  const results: SaveResult[] = [];
  const report = () => onProgress?.(results.map((result) => ({ ...result })));
  const nameOf = new Map(
    draft.components.map((component) => [component.key, component.name]),
  );
  const infosystemResult: SaveResult = {
    key: 'infosystem',
    part: 'infosystem',
    label: draft.name,
    status: 'done',
  };
  results.push(infosystemResult);
  let infosystemUuid: string;
  try {
    infosystemUuid = await saveInfosystem(draft, false);
  } catch (error) {
    infosystemResult.status = 'failed';
    infosystemResult.error = error;
    report();
    return { draft, results, ok: false };
  }
  let next: WizardDraft = { ...draft, infosystemUuid };
  report();

  const components: DraftComponent[] = [];
  for (const component of draft.components) {
    const result: SaveResult = {
      key: `component-${component.key}`,
      part: 'component',
      label: component.name,
      status: 'done',
    };
    results.push(result);
    try {
      components.push(await saveComponent(component, infosystemUuid, result));
    } catch (error) {
      result.status = 'failed';
      result.error = error;
      components.push(component);
    }
    report();
  }
  next = { ...next, components };

  const uuidOf = new Map(
    components
      .filter((component) => component.uuid)
      .map((component) => [component.key, component.uuid]),
  );
  const connections: DraftConnection[] = [];
  let stored: Dependency[] = [];
  try {
    stored = await loadStored(infosystemUuid, draft.connections);
  } catch {
    // Without the list, each confirmed connection is created afresh.
  }
  for (const connection of draft.connections) {
    if (connection.status !== 'confirmed') {
      // Not a part of the saved infosystem: brought in line quietly, a
      // detected one kept as a suggestion or dismissed.
      if (uuidOf.has(connection.from) && uuidOf.has(connection.to)) {
        try {
          connections.push(await saveConnection(connection, uuidOf, stored));
          continue;
        } catch {
          // Left as it is.
        }
      }
      connections.push(connection);
      continue;
    }
    const result: SaveResult = {
      key: `dependency-${connection.key}`,
      part: 'dependency',
      label: translate('{from} → {to}', {
        from: nameOf.get(connection.from),
        to: nameOf.get(connection.to),
      }),
      status: 'done',
    };
    results.push(result);
    if (!uuidOf.has(connection.from) || !uuidOf.has(connection.to)) {
      result.status = 'skipped';
      connections.push(connection);
      report();
      continue;
    }
    try {
      connections.push(await saveConnection(connection, uuidOf, stored));
    } catch (error) {
      result.status = 'failed';
      result.error = error;
      connections.push(connection);
    }
    report();
  }
  next = { ...next, connections };

  const ok = results.every((result) => result.status === 'done');
  if (ok && activate) {
    try {
      await infosystemsPartialUpdate({
        path: { uuid: infosystemUuid },
        body: { state: 'active' },
      });
    } catch (error) {
      infosystemResult.status = 'failed';
      infosystemResult.error = error;
      report();
      return { draft: next, results, ok: false };
    }
  }
  report();
  return { draft: next, results, ok };
};
