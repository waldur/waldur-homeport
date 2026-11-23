import { describe, expect, it } from 'vitest';

import {
  DraftComponent,
  DraftConnection,
  findCycle,
  getLayers,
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

  it('lays out what nothing depends on first', () => {
    const layers = getLayers(
      [component('db'), component('api'), component('lb')],
      [edge('lb', 'api', { status: 'pending' }), edge('api', 'db')],
    );
    expect(layers.map((layer) => layer.map((c) => c.key))).toEqual([
      ['lb'],
      ['api'],
      ['db'],
    ]);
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
