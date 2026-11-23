import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentSuggestion, Discovery } from 'waldur-js-client';
import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
} from 'waldur-js-client';

import {
  createSuggestedComponents,
  describeSuggestionSelector,
  getSelectedRows,
  toComponentRequest,
  toSuggestionRows,
} from './discovery';

const web: ComponentSuggestion = {
  name: 'etax-web',
  role: 'application',
  selector: { type: 'resource', offering_uuid: 'vm', name_glob: 'etax-web-*' },
  expected_min: 2,
  expected_max: 2,
  offering_uuid: 'vm',
  offering_name: 'Virtual machine',
  resources: [
    {
      uuid: 'r1',
      name: 'etax-web-1',
      state: 'OK',
      project_name: 'Tax',
      plan_name: 'Small',
    },
    {
      uuid: 'r2',
      name: 'etax-web-2',
      state: 'OK',
      project_name: 'Tax',
      plan_name: 'Small',
    },
  ],
};

const db: ComponentSuggestion = {
  ...web,
  name: 'etax-db',
  role: 'something-new',
  selector: { type: 'manual' },
  expected_min: 2,
  expected_max: 2,
  offering_name: 'Database',
  resources: [
    { ...web.resources[0], uuid: 'd1', name: 'etax-db-main' },
    { ...web.resources[1], uuid: 'd2', name: 'reporting' },
  ],
};

const discovery: Discovery = {
  suggestions: [web, db],
  held: [],
  containers: [],
};

describe('describeSuggestionSelector', () => {
  it('names the pattern and offering of a selector', () => {
    expect(describeSuggestionSelector(web)).toBe(
      'Name matches etax-web-* on Virtual machine',
    );
  });

  it('lists the resources of a suggestion bound by hand', () => {
    expect(describeSuggestionSelector(db)).toBe(
      'Bound by hand: etax-db-main, reporting',
    );
  });
});

describe('toSuggestionRows', () => {
  it('chooses every suggestion and keeps a known role', () => {
    const rows = toSuggestionRows(discovery);
    expect(rows.map((row) => row.selected)).toEqual([true, true]);
    expect(rows[0].role).toBe('application');
  });

  it('falls back to "other" for a role it does not know', () => {
    expect(toSuggestionRows(discovery)[1].role).toBe('other');
  });
});

describe('toComponentRequest', () => {
  it('creates a bound component with the suggested selector', () => {
    const [row] = toSuggestionRows(discovery);
    expect(toComponentRequest({ ...row, name: ' web ' }, 'is-1')).toEqual({
      infosystem: 'is-1',
      name: 'web',
      role: 'application',
      kind: 'bound',
      selector: {
        type: 'resource',
        offering_uuid: 'vm',
        name_glob: 'etax-web-*',
      },
      expected_min: 2,
      expected_max: 2,
    });
  });

  it('keeps the suggested name when the field was emptied', () => {
    const [row] = toSuggestionRows(discovery);
    expect(toComponentRequest({ ...row, name: '' }, 'is-1').name).toBe(
      'etax-web',
    );
  });

  it('gives a manual suggestion a manual selector', () => {
    const row = toSuggestionRows(discovery)[1];
    expect(toComponentRequest(row, 'is-1').selector).toEqual({
      type: 'manual',
    });
  });
});

describe('createSuggestedComponents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemComponentsBind).mockResolvedValue({} as any);
  });

  it('binds the resources of a manual component by hand', async () => {
    const rows = toSuggestionRows(discovery);
    const results = await createSuggestedComponents('is-1', rows);
    expect(infosystemComponentsCreate).toHaveBeenCalledTimes(2);
    // The selector component finds its resources itself.
    expect(infosystemComponentsBind).toHaveBeenCalledTimes(2);
    expect(infosystemComponentsBind).toHaveBeenCalledWith({
      path: { uuid: 'c-etax-db' },
      body: { resource: 'd1' },
    });
    expect(infosystemComponentsBind).toHaveBeenCalledWith({
      path: { uuid: 'c-etax-db' },
      body: { resource: 'd2' },
    });
    expect(results.map((result) => result.status)).toEqual(['done', 'done']);
  });

  it('reports a resource it could not bind and goes on', async () => {
    vi.mocked(infosystemComponentsBind)
      .mockResolvedValueOnce({} as any)
      .mockRejectedValueOnce({ resource: ['Already bound.'] });
    const results = await createSuggestedComponents(
      'is-1',
      toSuggestionRows(discovery),
    );
    expect(results[1]).toMatchObject({
      status: 'failed',
      unbound: ['reporting'],
    });
  });

  it('records a component that failed and creates the rest', async () => {
    vi.mocked(infosystemComponentsCreate)
      .mockRejectedValueOnce({ name: ['Taken.'] })
      .mockResolvedValueOnce({ data: { uuid: 'c-2' } } as any);
    const progress = vi.fn();
    const results = await createSuggestedComponents(
      'is-1',
      toSuggestionRows(discovery),
      progress,
    );
    expect(results.map((result) => result.status)).toEqual(['failed', 'done']);
    expect(progress).toHaveBeenCalledTimes(3);
  });

  it('creates only the chosen ones', () => {
    const rows = toSuggestionRows(discovery);
    rows[0].selected = false;
    expect(getSelectedRows(rows).map((row) => row.name)).toEqual(['etax-db']);
  });
});
