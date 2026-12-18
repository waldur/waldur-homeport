import { translate } from 'waldur-i18n-runtime';
import type { EstimateResource, Suggestion } from 'waldur-js-client';

import { buildChanges, Scenario } from './scenario';

/** Suggestions that carry changes; the others only inform. */
const ACTIONABLE_KINDS = ['redundancy', 'planned', 'cheaper_plan'];

export const isActionable = (suggestion: Pick<Suggestion, 'kind'>) =>
  ACTIONABLE_KINDS.includes(suggestion.kind);

export const getSuggestionKindLabel = (kind: string) =>
  ({
    redundancy: translate('Redundancy'),
    planned: translate('Planned component'),
    cheaper_plan: translate('Cheaper plan in the same offering'),
    price_change: translate('Price change'),
    unpriced: translate('No price'),
  })[kind] || kind;

/** Whether the scenario holds the changes of the suggestion. */
export const isSuggestionApplied = (scenario: Scenario, key: string) =>
  scenario.additions.some((addition) => addition.suggestion === key) ||
  Object.values(scenario.edits).some((edit) => edit.suggestion === key);

/** The scenario without what the suggestion put in it. */
export const withoutSuggestion = (
  scenario: Scenario,
  key: string,
): Scenario => ({
  edits: Object.fromEntries(
    Object.entries(scenario.edits).filter(
      ([, edit]) => edit.suggestion !== key,
    ),
  ),
  additions: scenario.additions.filter(
    (addition) => addition.suggestion !== key,
  ),
});

/**
 * The scenario with the suggestion's changes in it: a switch or removal
 * becomes the resource's edit, an addition a row of its own under the
 * suggestion's component.
 */
export const withSuggestion = (
  scenario: Scenario,
  suggestion: Suggestion,
): Scenario => {
  const key = suggestion.key;
  const base = withoutSuggestion(scenario, key);
  const edits = { ...base.edits };
  const additions = [...base.additions];
  suggestion.changes.forEach((change, index) => {
    if (change.action === 'switch' && change.resource) {
      edits[change.resource] = {
        ...edits[change.resource],
        plan: change.plan,
        removed: false,
        suggestion: key,
      };
    } else if (change.action === 'remove' && change.resource) {
      edits[change.resource] = { removed: true, suggestion: key };
    } else if (change.action === 'add' && change.component) {
      const plannedKey = `planned-${change.component}`;
      if (additions.some((addition) => addition.key === plannedKey)) return;
      additions.push({
        key: plannedKey,
        componentUuid: change.component,
        planned: true,
        project: change.project,
        suggestion: key,
      });
    } else if (change.action === 'add') {
      additions.push({
        key: `${key}-${index}`,
        componentUuid: suggestion.component_uuid || undefined,
        plan: change.plan,
        project: change.project,
        name: change.name,
        limits: change.limits,
        suggestion: key,
      });
    }
  });
  return { edits, additions };
};

export type GoalKey =
  'grow' | 'redundancy' | 'reduce' | 'component' | 'suggestions';

/** What the user may do to a resource in the wizard's Adjust step. */
export type AdjustAction = 'resize' | 'plan' | 'copy' | 'remove';

interface Goal {
  key: GoalKey;
  /** The suggestions the goal brings forward. */
  kinds: string[];
  actions: AdjustAction[];
  /** Planned components may be ordered. */
  planned: boolean;
}

export const GOALS: Goal[] = [
  {
    key: 'grow',
    kinds: ['redundancy'],
    actions: ['resize', 'copy'],
    planned: false,
  },
  {
    key: 'redundancy',
    kinds: ['redundancy'],
    actions: ['copy'],
    planned: false,
  },
  {
    key: 'reduce',
    kinds: ['cheaper_plan'],
    actions: ['resize', 'plan', 'remove'],
    planned: false,
  },
  {
    key: 'component',
    kinds: ['planned', 'redundancy'],
    actions: ['copy'],
    planned: true,
  },
  {
    key: 'suggestions',
    kinds: ACTIONABLE_KINDS,
    actions: ['resize', 'plan', 'copy', 'remove'],
    planned: true,
  },
];

export const getGoal = (key: GoalKey | undefined) =>
  GOALS.find((goal) => goal.key === key) || GOALS[GOALS.length - 1];

export const getGoalLabels = (): Record<
  GoalKey,
  { title: string; description: string }
> => ({
  grow: {
    title: translate('Grow capacity'),
    description: translate('Resize resources up or add copies of them.'),
  },
  redundancy: {
    title: translate('Add redundancy'),
    description: translate(
      'Copy a resource to another site, so one failure does not stop the system.',
    ),
  },
  reduce: {
    title: translate('Reduce cost'),
    description: translate(
      'Move to cheaper plans, resize down or remove resources.',
    ),
  },
  component: {
    title: translate('Add a component'),
    description: translate(
      'Order a planned component or add a copy of an existing one.',
    ),
  },
  suggestions: {
    title: translate('Start from the suggestions'),
    description: translate(
      'Review what is in the scenario and adjust anything else.',
    ),
  },
});

/** The suggestions the goal brings forward, the actionable ones. */
export const filterSuggestionsByGoal = (
  suggestions: Suggestion[],
  goal: GoalKey | undefined,
) => {
  const kinds = getGoal(goal).kinds;
  return suggestions.filter((suggestion) => kinds.includes(suggestion.kind));
};

const CSV_COLUMNS = [
  'resource',
  'component',
  'status',
  'offering',
  'plan',
  'changed_plan',
  'monthly_now',
  'monthly_after',
  'difference',
];

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The priced scenario as CSV: one row per resource it touches. */
export const scenarioToCsv = (resources: EstimateResource[]) =>
  [
    CSV_COLUMNS.join(','),
    ...resources
      .filter((entry) => entry.status !== 'unchanged')
      .map((entry) =>
        [
          entry.name,
          entry.component_name,
          entry.status,
          entry.offering_name,
          entry.plan_name,
          entry.changed_plan_name,
          entry.current,
          entry.changed,
          entry.difference,
        ]
          .map(csvCell)
          .join(','),
      ),
  ].join('\n');

/** The scenario as the estimate takes it, with the month and its figures. */
export const scenarioToJson = (
  scenario: Scenario,
  resources: EstimateResource[],
  month: string,
  defaultProject: string | undefined,
  totals: unknown,
) =>
  JSON.stringify(
    {
      month,
      changes: buildChanges(scenario, resources, defaultProject).changes,
      totals,
      resources: resources.filter((entry) => entry.status !== 'unchanged'),
    },
    null,
    2,
  );
