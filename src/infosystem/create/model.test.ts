import { describe, expect, it } from 'vitest';
import type { HeldResource } from 'waldur-js-client';

import {
  buildComponents,
  canShareHere,
  DraftComponent,
  DraftConnection,
  emptyDraft,
  findCycle,
  getHeldMap,
  mergeComponents,
  mergeDetected,
  splitComponent,
  syncReferences,
  toManifestYaml,
} from './model';

const component = (key: string, resources = [key]): DraftComponent => ({
  key,
  name: key,
  role: 'other',
  selector: { type: 'resource', name_glob: `${key}-*` },
  resources: resources.map((uuid) => ({ uuid, name: `${uuid}-1` })),
});

const edge = (
  from: string,
  to: string,
  change: Partial<DraftConnection> = {},
): DraftConnection => ({
  key: `${from}>${to}:`,
  from,
  to,
  port: null,
  protocol: '',
  origin: 'user',
  status: 'confirmed',
  type: 'depends_on',
  criticality: 'hard',
  ...change,
});

describe('infosystem create model', () => {
  it('finds a cycle among confirmed depends-on connections only', () => {
    const chain = [edge('lb', 'api'), edge('api', 'db')];
    expect(findCycle(chain)).toBeNull();
    expect(findCycle([...chain, edge('db', 'lb')])).toEqual([
      'lb',
      'api',
      'db',
      'lb',
    ]);
    expect(
      findCycle([...chain, edge('db', 'lb', { status: 'pending' })]),
    ).toBeNull();
    expect(
      findCycle([...chain, edge('db', 'lb', { type: 'connects_to' })]),
    ).toBeNull();
  });

  it('marks the volumes that came with a machine as that component’s', () => {
    const machine = {
      uuid: 'r-db',
      name: 'db-1',
      resource_uuid: 'aaaa-0002',
    } as any;
    const volume = {
      uuid: 'r-vol',
      name: 'db-1-data',
      backend_metadata: { instance_uuid: 'aaaa0002' },
    } as any;
    const components = buildComponents(
      {
        suggestions: [
          {
            name: 'db',
            role: 'database',
            selector: { type: 'resource' },
            resources: [{ uuid: 'r-db', name: 'db-1' }],
          },
        ],
      } as any,
      [volume],
      [machine, volume],
    );
    expect(components.map((c) => [c.name, c.volumesOf])).toEqual([
      ['db', undefined],
      ['db volumes', 's0'],
    ]);
    // Once something else joins them, they are volumes no longer.
    const merged = mergeComponents(
      [components[1], component('x')],
      [components[1].key, 'x'],
    );
    expect(merged[0].volumesOf).toBeUndefined();
  });

  it('merges into a manual component and splits per resource', () => {
    const merged = mergeComponents(
      [component('a'), component('b'), component('c')],
      ['a', 'c'],
    );
    expect(merged.map((c) => c.key)).toEqual(['a', 'b']);
    expect(merged[0].selector).toEqual({ type: 'manual' });
    expect(merged[0].resources.map((r) => r.uuid)).toEqual(['a', 'c']);

    const split = splitComponent(merged, 'a');
    expect(split.map((c) => c.name)).toEqual(['a-1', 'c-1', 'b']);
    expect(split.every((c) => c.resources.length === 1)).toBe(true);
  });

  it('keeps decisions about connections found again', () => {
    const previous = [
      {
        ...edge('api', 'db'),
        key: 'api>db:5432',
        port: 5432,
        origin: 'detected' as const,
        status: 'dismissed' as const,
      },
      edge('lb', 'api'),
      edge('gone', 'api'),
    ];
    const merged = mergeDetected(
      [
        {
          from_component: 'API',
          to_component: 'DB',
          port: 5432,
          protocol: 'tcp',
          confidence: 'high',
          type: 'depends_on',
          criticality: 'hard',
          detail: {},
        },
      ],
      new Map([
        ['API', 'api'],
        ['DB', 'db'],
      ]),
      previous,
      new Set(['api', 'db', 'lb']),
    );
    expect(merged.map((c) => [c.key, c.status])).toEqual([
      ['api>db:5432', 'dismissed'],
      ['lb>api:', 'confirmed'],
    ]);
  });
});

const heldRow = (
  uuid: string,
  name: string,
  change: Partial<HeldResource> = {},
): HeldResource => ({
  uuid,
  name,
  state: 'OK',
  project_name: 'Registry',
  plan_name: '',
  component_name: 'registry-lb',
  environment_name: 'Population registry',
  environment_uuid: 'is-1',
  component_uuid: 'owner-lb',
  can_reference: true,
  ...change,
});

describe('shared components in the wizard', () => {
  const held = getHeldMap([
    heldRow('lb-1', 'registry-lb-1'),
    heldRow('lb-2', 'registry-lb-2'),
    heldRow('db-1', 'registry-db-1', {
      component_name: 'registry-db',
      component_uuid: 'owner-db',
      can_reference: false,
    }),
    heldRow('own-1', 'analytics-1', {
      component_name: 'analytics',
      component_uuid: 'own',
      environment_uuid: 'is-2',
    }),
  ]);

  it('shares only the components of another infosystem the user may change', () => {
    expect(canShareHere(held.get('lb1'), 'is-2')).toBe(true);
    expect(canShareHere(held.get('db1'), 'is-2')).toBe(false);
    // Discovery does not know which infosystem it runs for.
    expect(canShareHere(held.get('own1'), 'is-2')).toBe(false);
  });

  it('adds one reference per chosen component, with all its resources and a free name', () => {
    const components = syncReferences(
      [component('registry-lb')],
      ['owner-lb'],
      held,
      [],
      'is-2',
    );
    const reference = components[1];
    expect(reference.name).toBe('registry-lb 2');
    expect(reference.resources.map((resource) => resource.uuid)).toEqual([
      'lb-1',
      'lb-2',
    ]);
    expect(reference.reference).toEqual({
      componentUuid: 'owner-lb',
      componentName: 'registry-lb',
      infosystemUuid: 'is-1',
      infosystemName: 'Population registry',
    });
  });

  it('keeps an edited reference and drops one no longer chosen', () => {
    const [added] = syncReferences([], ['owner-lb'], held, [], 'is-2');
    const renamed: DraftComponent = {
      ...added,
      name: 'shared lb',
      role: 'load-balancer',
    };
    expect(syncReferences([renamed], ['owner-lb'], held, [], 'is-2')).toEqual([
      renamed,
    ]);
    expect(syncReferences([renamed], [], held, [], 'is-2')).toEqual([]);
  });

  it('neither merges nor splits a reference', () => {
    const [reference] = syncReferences([], ['owner-lb'], held, [], 'is-2');
    const components = [component('api'), reference];
    expect(mergeComponents(components, ['api', reference.key])).toBe(
      components,
    );
    expect(splitComponent(components, reference.key)).toEqual(components);
  });

  it('lists a reference in the manifest with its owner and no resources', () => {
    const [reference] = syncReferences([], ['owner-lb'], held, [], 'is-2');
    const yaml = toManifestYaml({
      ...emptyDraft('c-1', 'Agency'),
      name: 'Analytics',
      components: [reference],
    });
    expect(yaml).toContain('kind: reference');
    expect(yaml).toContain('infosystem: Population registry');
    expect(yaml).not.toContain('registry-lb-1');
  });
});
