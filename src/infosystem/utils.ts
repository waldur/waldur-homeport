import type {
  Component,
  ComponentKindEnum,
  ComponentRoleEnum,
  EstimateChangeActionEnum,
  EstimateChangeRequest,
  InfosystemStateEnum,
  PatchedComponentRequest,
} from 'waldur-js-client';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { getErrorStatus } from '@/error/utils';
import { translate } from '@/i18n';

export const getStateLabel = (state: InfosystemStateEnum | string) =>
  ({
    draft: translate('Draft'),
    active: translate('Active'),
    retired: translate('Retired'),
  })[state] ?? state;

export const getStateOptions = () =>
  (['draft', 'active', 'retired'] as InfosystemStateEnum[]).map((value) => ({
    value,
    label: getStateLabel(value),
  }));

export const getRoleLabel = (role: ComponentRoleEnum | string) =>
  ({
    database: translate('Database'),
    application: translate('Application'),
    cache: translate('Cache'),
    queue: translate('Queue'),
    'load-balancer': translate('Load balancer'),
    monitoring: translate('Monitoring'),
    other: translate('Other'),
  })[role] ?? role;

export const getRoleOptions = () =>
  (
    [
      'application',
      'database',
      'cache',
      'queue',
      'load-balancer',
      'monitoring',
      'other',
    ] as ComponentRoleEnum[]
  ).map((value) => ({ value, label: getRoleLabel(value) }));

export const getKindLabel = (kind: ComponentKindEnum | string) =>
  ({
    bound: translate('Bound'),
    planned: translate('Planned'),
    external: translate('External'),
  })[kind] ?? kind;

export const getKindOptions = () =>
  (['bound', 'planned', 'external'] as ComponentKindEnum[]).map((value) => ({
    value,
    label: getKindLabel(value),
  }));

export const getDriftLabel = (code: string) =>
  ({
    none_bound: translate('Nothing bound'),
    below_min: translate('Below minimum'),
    above_max: translate('Above maximum'),
    mixed_plans: translate('Mixed plans'),
    not_observed: translate('Not observed'),
  })[code] ?? code;

export const getDriftDescription = (code: string) =>
  ({
    none_bound: translate('No resource is bound to this component.'),
    below_min: translate(
      'Fewer resources are bound than the expected minimum.',
    ),
    above_max: translate('More resources are bound than the expected maximum.'),
    mixed_plans: translate('The bound resources are on different plans.'),
    not_observed: translate(
      'The component is bound to objects inside a resource, whose number is not reported.',
    ),
  })[code];

export const getWindowOptions = () => [
  { value: 'month', label: translate('Month') },
  { value: 'year', label: translate('Year') },
];

export const getActionLabel = (action: EstimateChangeActionEnum | string) =>
  ({
    resize: translate('Resize'),
    switch: translate('Switch plan'),
    add: translate('Add'),
    remove: translate('Remove'),
  })[action] ?? action;

export const formatExpectedRange = (
  min: number | null | undefined,
  max: number | null | undefined,
) => {
  const hasMin = min !== null && min !== undefined;
  const hasMax = max !== null && max !== undefined;
  if (!hasMin && !hasMax) return null;
  if (hasMin && hasMax) return min === max ? `${min}` : `${min}–${max}`;
  if (hasMin) return `≥ ${min}`;
  return `≤ ${max}`;
};

export interface SelectorNames {
  offering?: string;
  plan?: string;
  project?: string;
}

/**
 * A component's selector as short label/value parts, for a table cell.
 * Names of the offering, plan and project are filled in by the caller once
 * they are known; the UUID stands in until then.
 */
export const describeSelector = (
  selector: Record<string, unknown> | undefined,
  names: SelectorNames = {},
): string[] => {
  if (!selector || !selector.type) return [];
  if (selector.type === 'manual') return [translate('Bound by hand')];
  const parts: string[] = [];
  if (selector.offering_uuid) {
    parts.push(
      translate('Offering: {name}', {
        name: names.offering || String(selector.offering_uuid),
      }),
    );
  }
  if (selector.offering_type) {
    parts.push(
      translate('Type: {type}', { type: String(selector.offering_type) }),
    );
  }
  if (selector.plan_uuid) {
    parts.push(
      translate('Plan: {name}', {
        name: names.plan || String(selector.plan_uuid),
      }),
    );
  }
  if (selector.project_uuid) {
    parts.push(
      translate('Project: {name}', {
        name: names.project || String(selector.project_uuid),
      }),
    );
  }
  if (selector.name_glob) {
    parts.push(translate('Name: {glob}', { glob: String(selector.name_glob) }));
  }
  if (!parts.length) parts.push(translate('Any resource'));
  return parts;
};

interface NamedRef {
  uuid: string;
  name?: string;
}

export interface ComponentFormValues {
  name: string;
  description?: string;
  role?: ComponentRoleEnum;
  kind: ComponentKindEnum;
  selector_type?: 'resource' | 'manual';
  offering?: NamedRef | null;
  plan?: string | null;
  project?: NamedRef | null;
  name_glob?: string;
  offering_type?: string;
  expected_min?: number | string | null;
  expected_max?: number | string | null;
  /** Percent, e.g. 99.5; the API stores a fraction. */
  availability?: number | string | null;
  window?: string | null;
  jurisdiction?: string;
}

const toNumberOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const compact = (object: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(object).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        !(typeof value === 'string' && value.trim() === ''),
    ),
  );

/**
 * The PATCH/POST body for a component. Fields that belong to another kind
 * are cleared, so switching a component from bound to external drops its
 * selector, as the API requires.
 */
export const toComponentPayload = (
  values: ComponentFormValues,
): PatchedComponentRequest => {
  const base: PatchedComponentRequest = {
    name: values.name,
    description: values.description || '',
    role: values.role,
    kind: values.kind,
  };
  if (values.kind === 'external') {
    const availability = toNumberOrNull(values.availability);
    return {
      ...base,
      selector: {},
      expected_min: null,
      expected_max: null,
      intended_plan: null,
      declared: compact({
        availability:
          availability === null
            ? undefined
            : Math.round(availability * 1000) / 100000,
        window: values.window,
        jurisdiction: values.jurisdiction,
      }),
    };
  }
  if (values.kind === 'planned') {
    return {
      ...base,
      selector: {},
      expected_min: toNumberOrNull(values.expected_min),
      expected_max: toNumberOrNull(values.expected_max),
      intended_plan: values.plan || null,
      declared: {},
    };
  }
  const selector =
    values.selector_type === 'manual'
      ? { type: 'manual' }
      : {
          type: 'resource',
          ...compact({
            offering_uuid: values.offering?.uuid,
            offering_type: values.offering_type,
            plan_uuid: values.offering?.uuid ? values.plan : undefined,
            project_uuid: values.project?.uuid,
            name_glob: values.name_glob,
          }),
        };
  return {
    ...base,
    selector,
    expected_min: toNumberOrNull(values.expected_min),
    expected_max: toNumberOrNull(values.expected_max),
    intended_plan: null,
    declared: {},
  };
};

/** The form values for an existing component. */
export const toComponentFormValues = (
  component: Component,
  names: { offering?: NamedRef | null; project?: NamedRef | null } = {},
): ComponentFormValues => {
  const selector = (component.selector || {}) as Record<string, string>;
  const declared = (component.declared || {}) as Record<string, unknown>;
  const availability = toNumberOrNull(declared.availability);
  return {
    name: component.name,
    description: component.description,
    role: component.role,
    kind: component.kind || 'bound',
    selector_type: selector.type === 'manual' ? 'manual' : 'resource',
    offering:
      names.offering ||
      (selector.offering_uuid ? { uuid: selector.offering_uuid } : null),
    plan:
      component.kind === 'planned'
        ? component.intended_plan
        : selector.plan_uuid || null,
    project:
      names.project ||
      (selector.project_uuid ? { uuid: selector.project_uuid } : null),
    name_glob: selector.name_glob,
    offering_type: selector.offering_type,
    expected_min: component.expected_min,
    expected_max: component.expected_max,
    availability:
      availability === null ? null : Math.round(availability * 100000) / 1000,
    window: (declared.window as string) || null,
    jurisdiction: (declared.jurisdiction as string) || '',
  };
};

export interface ChangeRow {
  key: string;
  action: EstimateChangeActionEnum;
  /** Bound resource, for resize, switch and remove. */
  resource?: string;
  /** Target plan, for switch and add from a plan. */
  plan?: string;
  /** Offering the plan of an addition is picked from. */
  offering?: NamedRef | null;
  /** Planned component, for add from a component. */
  component?: string;
  addFrom?: 'plan' | 'component';
  project?: string;
  name?: string;
  /** Typed limit values, keyed by component type. */
  limits?: Record<string, string | number>;
}

const toLimits = (limits: ChangeRow['limits']) => {
  const result: Record<string, number> = {};
  Object.entries(limits || {}).forEach(([key, value]) => {
    const number = toNumberOrNull(value);
    if (number !== null) result[key] = number;
  });
  return Object.keys(result).length ? result : undefined;
};

/** One scenario row as the estimate endpoint takes it. */
export const toEstimateChange = (row: ChangeRow): EstimateChangeRequest => {
  switch (row.action) {
    case 'resize':
      return compact({
        action: row.action,
        resource: row.resource,
        limits: toLimits(row.limits),
      }) as EstimateChangeRequest;
    case 'switch':
      return compact({
        action: row.action,
        resource: row.resource,
        plan: row.plan,
      }) as EstimateChangeRequest;
    case 'remove':
      return compact({
        action: row.action,
        resource: row.resource,
      }) as EstimateChangeRequest;
    case 'add':
      return compact({
        action: row.action,
        ...(row.addFrom === 'component'
          ? { component: row.component }
          : { plan: row.plan }),
        project: row.project,
        name: row.name,
        limits: toLimits(row.limits),
      }) as EstimateChangeRequest;
    default:
      return { action: row.action };
  }
};

/** Why a row cannot be sent yet, or null when it is complete. */
export const getChangeRowProblem = (row: ChangeRow): string | null => {
  if (row.action !== 'add' && !row.resource) {
    return translate('Choose a resource.');
  }
  if (row.action === 'switch' && !row.plan) {
    return translate('Choose a plan.');
  }
  if (row.action === 'resize' && !toLimits(row.limits)) {
    return translate('Enter at least one limit.');
  }
  if (row.action === 'add') {
    if (row.addFrom === 'component' && !row.component) {
      return translate('Choose a planned component.');
    }
    if (row.addFrom !== 'component' && !row.plan) {
      return translate('Choose a plan.');
    }
  }
  return null;
};

/** The messages of a 400 from the estimate endpoint: {"changes": ["…"]}. */
export const getEstimateErrorMessages = (
  body: Record<string, unknown> | undefined,
): string[] => {
  if (!body) return [];
  const messages: string[] = [];
  const collect = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object')
      Object.values(value).forEach(collect);
    else if (value !== undefined && value !== null && value !== '')
      messages.push(String(value));
  };
  if (body.changes !== undefined) collect(body.changes);
  else collect(body);
  return messages;
};

/**
 * Titles of the estimate totals. An amount that could not be estimated is
 * unknown, not free, so totals that leave one out say they are partial.
 */
export const getTotalLabels = (hasUnknown: boolean) =>
  hasUnknown
    ? {
        monthly: translate('Known monthly costs'),
        yearly: translate('Known yearly costs'),
        oneOff: translate('Known one-off costs'),
      }
    : {
        monthly: translate('Monthly'),
        yearly: translate('Yearly'),
        oneOff: translate('One-off'),
      };

/**
 * Why the estimate endpoint will not show the user prices, or null when it
 * did not refuse. It answers 403 with the reason while the portal conceals
 * prices, or while the organization keeps billing from its project members.
 */
export const getEstimateRefusal = (error: unknown): string | null => {
  if (getErrorStatus(error) !== 403) return null;
  const detail = getErrorBody(error)?.detail;
  return typeof detail === 'string' && detail
    ? detail
    : translate('Costs of this infosystem are not shown to you.');
};

/**
 * The marker of a component whose connections the user may not see: a
 * project member is told only the name, kind and role of a component that
 * reaches resources outside their projects.
 */
export const getDetailsHiddenLabel = () =>
  translate('Connected to resources outside your projects');

/** Says what the infosystem-wide findings leave out for a project member. */
export const getHiddenComponentsNote = (hidden: number) =>
  hidden
    ? translate(
        'Components connected to resources outside your projects are not counted.',
      )
    : null;

/** The live bindings of the components whose details the user sees. */
export const countVisibleBindings = (
  components: { details_hidden: boolean; count: number | null }[],
) =>
  components.reduce(
    (sum, component) =>
      component.details_hidden ? sum : sum + (component.count ?? 0),
    0,
  );
