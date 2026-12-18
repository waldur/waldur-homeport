import type {
  ComponentRoleEnum,
  DraftComponentRequest,
  TemplateComponent,
} from 'waldur-js-client';

/**
 * A template put together in the calculator: functions priced like a
 * published template's, saved nowhere. Each keeps a uuid of its own so the
 * offering chosen for it and the phases it is left out of stay with it.
 */
export interface DraftFunction {
  uuid: string;
  name: string;
  role: ComponentRoleEnum;
  /** The category's uuid; empty until one is chosen. */
  category: string;
  offering_type: string;
  sizing: Record<string, number>;
  count: number;
}

/** The value of the template field that stands for a draft. */
export const CUSTOM = 'custom';

const newUuid = () => crypto.randomUUID().replaceAll('-', '');

export const newFunction = (name: string, category = ''): DraftFunction => ({
  uuid: newUuid(),
  name,
  role: 'other',
  category,
  offering_type: '',
  sizing: {},
  count: 1,
});

/**
 * A template's functions to change: the same uuids, so the offerings chosen
 * for them carry over.
 */
export const draftFromTemplate = (
  components: TemplateComponent[] = [],
): DraftFunction[] =>
  components.map((component) => ({
    uuid: component.uuid,
    name: component.name,
    role: component.role || 'other',
    category: component.category || '',
    offering_type: component.offering_type || '',
    sizing: { ...(component.sizing || {}) },
    count: component.count || 1,
  }));

/** Why a function cannot be priced yet, if it cannot. */
export const getFunctionProblem = (
  item: DraftFunction,
  functions: DraftFunction[],
  labels: { name: string; category: string; duplicate: string },
) => {
  const name = item.name.trim();
  if (!name) return labels.name;
  if (!item.category) return labels.category;
  if (
    functions.find((other) => other.name.trim() === name)?.uuid !== item.uuid
  ) {
    return labels.duplicate;
  }
  return '';
};

/** The functions the backend can price, as it takes them. */
export const draftRequest = (
  functions: DraftFunction[],
  isValid: (item: DraftFunction) => boolean,
): DraftComponentRequest[] =>
  functions.filter(isValid).map((item) => ({
    uuid: item.uuid,
    name: item.name.trim(),
    role: item.role,
    category: item.category,
    offering_type: item.offering_type,
    sizing: item.sizing,
    count: Math.max(item.count, 1),
  }));
