import { describe, expect, it } from 'vitest';

import { EMPTY_SCENARIO } from './scenario';
import {
  filterSuggestionsByGoal,
  isSuggestionApplied,
  scenarioToCsv,
  withoutSuggestion,
  withSuggestion,
} from './suggestions';

const suggestion = (overrides = {}) =>
  ({
    kind: 'redundancy',
    key: 'redundancy:c-db',
    title: 'database has no copy on another site',
    detail: 'Add a copy of etax-db on EE03',
    component_uuid: 'c-db',
    resource_uuid: 'r-db',
    changes: [
      {
        action: 'add',
        plan: 'plan-ee03',
        project: 'p-1',
        name: 'etax-db (copy)',
        limits: { cores: 16 },
      },
    ],
    monthly_difference: '203.00',
    yearly_difference: '2436.00',
    effective_month: null,
    plan_description: '',
    plus_usage: false,
    ...overrides,
  }) as any;

const CHEAPER = suggestion({
  kind: 'cheaper_plan',
  key: 'cheaper_plan:r-x:plan-shared',
  resource_uuid: 'r-x',
  changes: [{ action: 'switch', resource: 'r-x', plan: 'plan-shared' }],
});

const PLANNED = suggestion({
  kind: 'planned',
  key: 'planned:c-lb',
  component_uuid: 'c-lb',
  resource_uuid: null,
  changes: [{ action: 'add', component: 'c-lb', name: 'lb' }],
});

describe('suggestions in a scenario', () => {
  it('adds a copy under its component, and takes it out again', () => {
    const scenario = withSuggestion(EMPTY_SCENARIO, suggestion());
    expect(scenario.additions).toEqual([
      {
        key: 'redundancy:c-db-0',
        componentUuid: 'c-db',
        plan: 'plan-ee03',
        project: 'p-1',
        name: 'etax-db (copy)',
        limits: { cores: 16 },
        suggestion: 'redundancy:c-db',
      },
    ]);
    expect(isSuggestionApplied(scenario, 'redundancy:c-db')).toBe(true);
    const cleared = withoutSuggestion(scenario, 'redundancy:c-db');
    expect(cleared).toEqual(EMPTY_SCENARIO);
  });

  it('turns a switch into the edit of its resource', () => {
    const scenario = withSuggestion(EMPTY_SCENARIO, CHEAPER);
    expect(scenario.edits['r-x']).toEqual({
      plan: 'plan-shared',
      removed: false,
      suggestion: CHEAPER.key,
    });
    expect(withoutSuggestion(scenario, CHEAPER.key).edits).toEqual({});
  });

  it('includes a planned component as the Plan tab does', () => {
    const scenario = withSuggestion(EMPTY_SCENARIO, PLANNED);
    expect(scenario.additions[0]).toMatchObject({
      key: 'planned-c-lb',
      componentUuid: 'c-lb',
      planned: true,
    });
  });

  it('keeps what the user changed by hand when a suggestion goes', () => {
    const scenario = withSuggestion(
      { edits: { 'r-db': { removed: true } }, additions: [] },
      CHEAPER,
    );
    expect(withoutSuggestion(scenario, CHEAPER.key).edits).toEqual({
      'r-db': { removed: true },
    });
  });

  it('applies a suggestion once however often it is added', () => {
    const once = withSuggestion(EMPTY_SCENARIO, suggestion());
    expect(withSuggestion(once, suggestion()).additions).toHaveLength(1);
  });
});

describe('goals', () => {
  const all = [suggestion(), CHEAPER, PLANNED];

  it.each([
    ['redundancy', ['redundancy']],
    ['reduce', ['cheaper_plan']],
    ['component', ['redundancy', 'planned']],
    ['suggestions', ['redundancy', 'cheaper_plan', 'planned']],
  ])('brings forward the suggestions of "%s"', (goal, kinds) => {
    expect(
      filterSuggestionsByGoal(all, goal as any).map((item) => item.kind),
    ).toEqual(kinds);
  });

  it('never pins an informational suggestion', () => {
    expect(
      filterSuggestionsByGoal(
        [suggestion({ kind: 'price_change', key: 'price_change:r-db' })],
        'suggestions',
      ),
    ).toEqual([]);
  });
});

describe('export', () => {
  it('writes one CSV row per changed resource, quoting where needed', () => {
    const csv = scenarioToCsv([
      {
        name: 'db, primary',
        component_name: 'database',
        status: 'switched',
        offering_name: 'Cloud',
        plan_name: 'Large',
        changed_plan_name: 'Small',
        current: '100.00',
        changed: '40.00',
        difference: '-60.00',
      },
      { name: 'web', status: 'unchanged' },
    ] as any);
    expect(csv.split('\n')).toEqual([
      'resource,component,status,offering,plan,changed_plan,monthly_now,monthly_after,difference',
      '"db, primary",database,switched,Cloud,Large,Small,100.00,40.00,-60.00',
    ]);
  });
});
