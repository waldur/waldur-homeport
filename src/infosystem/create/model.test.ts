import { describe, expect, it } from 'vitest';

import {
  buildComponents,
  DraftComponent,
  DraftConnection,
  findCycle,
  mergeComponents,
  mergeDetected,
  splitComponent,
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
