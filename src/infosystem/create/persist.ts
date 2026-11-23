import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
  infosystemComponentsPartialUpdate,
  infosystemDependenciesCreate,
  infosystemDependenciesDestroy,
  infosystemDependenciesPartialUpdate,
  infosystemsCreate,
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

const saveConnection = async (
  connection: DraftConnection,
  uuidOf: Map<string, string>,
): Promise<DraftConnection> => {
  if (connection.status !== 'confirmed') {
    if (connection.uuid) {
      await infosystemDependenciesDestroy({ path: { uuid: connection.uuid } });
    }
    return { ...connection, uuid: undefined };
  }
  if (connection.uuid) {
    await infosystemDependenciesPartialUpdate({
      path: { uuid: connection.uuid },
      body: { type: connection.type, criticality: connection.criticality },
    });
    return connection;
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
  for (const connection of draft.connections) {
    if (connection.status !== 'confirmed' && !connection.uuid) {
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
      connections.push(await saveConnection(connection, uuidOf));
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
