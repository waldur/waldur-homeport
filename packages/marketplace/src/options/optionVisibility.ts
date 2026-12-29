import { translate } from 'waldur-i18n-runtime';
import {
  OptionField,
  OptionVisibleIf,
  OptionVisibleIfOperatorEnum,
} from 'waldur-js-client';

/**
 * Offering options can carry a `visible_if` rule: the option is shown only
 * when an earlier option has one of the listed values or, with the
 * `not_empty` operator, has any value at all. A hidden option counts as
 * having no value, so hiding cascades down a chain of rules. This mirrors
 * `get_hidden_options` in waldur-mastermind (common/serializers.py).
 */

type OptionsMap = Record<string, Partial<OptionField> | null | undefined>;

/**
 * How a rule reads the option it refers to: `in` (the default) shows the
 * option when that one has one of the rule's values, `not_empty` when it has
 * any value.
 */
type VisibleIfOperator = OptionVisibleIfOperatorEnum;

/**
 * A `visible_if` rule. The published SDK does not yet know the operator, and
 * still requires values, which a `not_empty` rule does without.
 */
export type VisibleIfRule = Omit<OptionVisibleIf, 'values'> & {
  operator?: VisibleIfOperator;
  values?: OptionVisibleIf['values'];
};

export const isNotEmptyRule = (rule: Partial<VisibleIfRule> | undefined) =>
  rule?.operator === 'not_empty';

/** Option types whose given values can decide whether another is shown. */
const VISIBLE_IF_FIELD_TYPES = [
  'boolean',
  'select_string',
  'select_string_multi',
] as const;

export const isVisibleIfFieldType = (type: string | undefined) =>
  (VISIBLE_IF_FIELD_TYPES as readonly string[]).includes(type);

/**
 * Option types that cannot decide whether another option has a value: a sum
 * is never filled in, a secret is not kept with the other values, and a
 * boolean sends nothing until touched but false once unticked, so the same
 * "off" would hide the option in one case and show it in the other.
 */
const NOT_EMPTY_EXCLUDED_TYPES = ['component_sum', 'secret', 'boolean'];

/** Whether an option of `type` can control a "has a value" rule. */
export const isNotEmptyFieldType = (type: string | undefined) =>
  Boolean(type) && !NOT_EMPTY_EXCLUDED_TYPES.includes(type);

/**
 * Whether a "has a value" rule reads `value` as no value. Mirrors
 * `_is_empty_option_value`: a blank text, an empty list or object, or
 * nothing; `false` and `0` are values. Wider than `isEmptyOptionValue` in
 * requiredOptions, for which an empty list is an answer.
 */
export const hasNoValueForVisibility = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return value.trim() === '';
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (value && typeof value === 'object') {
    return Object.keys(value).length === 0;
  }
  return value === undefined || value === null;
};

/**
 * Keys inside a structured option's value that a rule can name with a dotted
 * path (`k8s_cluster.install_longhorn`), each with the option type its value
 * reads as. The server accepts any key of these option types; the editor
 * offers these. The load balancer is left out: older clusters lack the key
 * and had one, which a boolean rule would read as unticked.
 */
const getStructuredVisibleIfKeys = (): Record<
  string,
  Array<{ key: string; label: string; option: Partial<OptionField> }>
> => ({
  k8s_cluster_config: [
    {
      key: 'install_longhorn',
      label: translate('Longhorn installed'),
      option: { type: 'boolean' },
    },
    {
      key: 'topology',
      label: translate('Topology'),
      option: {
        type: 'select_string',
        choices: ['1-datacenter', '3-datacenter'],
      },
    },
  ],
});

/**
 * The option a rule's field refers to, and the keys into it. Mirrors
 * `split_visible_if_field` in waldur-mastermind: a field naming an option is
 * that option; otherwise it is read as `<option>.<key>[.<key>…]`.
 */
export const splitVisibleIfField = (
  field: string | undefined,
  options: OptionsMap | undefined,
): { name?: string; keys: string[] } => {
  if (!field || !options) {
    return { keys: [] };
  }
  if (field in options) {
    return { name: field, keys: [] };
  }
  const [name, ...keys] = field.split('.');
  if (!(name in options) || keys.length === 0 || keys.some((key) => !key)) {
    return { keys: [] };
  }
  return { name, keys };
};

const isStructuredOption = (option: Partial<OptionField> | null | undefined) =>
  Boolean(option && option.type in getStructuredVisibleIfKeys());

const getNestedValue = (value: unknown, keys: string[]) =>
  keys.reduce<unknown>(
    (current, key) =>
      current && typeof current === 'object' && !Array.isArray(current)
        ? (current as Record<string, unknown>)[key]
        : undefined,
    value,
  );

/** Mirrors `_nested_value_matches`: booleans for a flag, else strings. */
const nestedValueMatches = (
  value: unknown,
  values: OptionVisibleIf['values'],
): boolean => {
  if (values.length > 0 && values.every((item) => typeof item === 'boolean')) {
    // Read as a boolean option's value is, so "true" or 1 counts as ticked.
    const flag =
      value === undefined || value === null ? false : toBoolean(value);
    return flag !== undefined && values.includes(flag);
  }
  if (typeof value === 'string') {
    return values.includes(value);
  }
  if (Array.isArray(value)) {
    return value.some(
      (item) => typeof item === 'string' && values.includes(item),
    );
  }
  return false;
};

/**
 * Fields an option can be shown on that live inside the earlier options
 * `keys`: `<option>.<key>` for each offered key of a structured option.
 */
export const getStructuredVisibleIfFields = (
  options: OptionsMap | undefined,
  keys: string[],
): string[] =>
  keys.flatMap((name) =>
    (getStructuredVisibleIfKeys()[options?.[name]?.type] || []).map(
      ({ key }) => `${name}.${key}`,
    ),
  );

/**
 * What a rule's field reads as, for its values to be picked and checked: the
 * option itself, or for a key inside a structured option, that key's own
 * stand-in option, labelled after the option it is in.
 */
export const getVisibleIfSource = (
  field: string | undefined,
  options: OptionsMap | undefined,
): Partial<OptionField> | undefined => {
  const { name, keys } = splitVisibleIfField(field, options);
  if (!name) {
    return undefined;
  }
  if (keys.length === 0) {
    return options[name] || undefined;
  }
  const parent = options[name];
  const known = (getStructuredVisibleIfKeys()[parent?.type] || []).find(
    (entry) => entry.key === keys.join('.'),
  );
  if (!known) {
    return undefined;
  }
  return {
    ...known.option,
    label: `${parent?.label || name}: ${known.label}`,
  };
};

const TRUE_VALUES = [true, 'true', 'True', 'TRUE', 1, '1', 'yes', 'on'];
const FALSE_VALUES = [false, 'false', 'False', 'FALSE', 0, '0', 'no', 'off'];

const toBoolean = (value: unknown): boolean | undefined => {
  if (TRUE_VALUES.includes(value as any)) return true;
  if (FALSE_VALUES.includes(value as any)) return false;
  return undefined;
};

// A select field may hold the raw choice or a `{ value }` option object.
const toChoice = (value: unknown) =>
  value && typeof value === 'object' && 'value' in (value as any)
    ? (value as any).value
    : value;

export const optionValueMatches = (
  option: Partial<OptionField> | null | undefined,
  value: unknown,
  values: OptionVisibleIf['values'],
): boolean => {
  if (!option) {
    return false;
  }
  if (option.type === 'boolean') {
    // An unticked checkbox has no value at all, so a missing value means
    // false; otherwise a "show when unchecked" rule would never match.
    const bool =
      value === undefined || value === null ? false : toBoolean(value);
    return bool !== undefined && values.includes(bool);
  }
  if (value === undefined || value === null) {
    return false;
  }
  switch (option.type) {
    case 'select_string': {
      const choice = toChoice(value);
      return typeof choice === 'string' && values.includes(choice);
    }
    case 'select_string_multi': {
      const selected = Array.isArray(value) ? value : [value];
      return selected.some((item) => {
        const choice = toChoice(item);
        return typeof choice === 'string' && values.includes(choice);
      });
    }
    default:
      return false;
  }
};

/** Keys of the options hidden by their `visible_if` rules. */
export const getHiddenOptionKeys = (
  options: OptionsMap | undefined,
  values: Record<string, unknown> | undefined | null,
): Set<string> => {
  const hidden = new Set<string>();
  if (!options) {
    return hidden;
  }
  const currentValues = values || {};
  const visibility: Record<string, boolean> = {};

  const isVisible = (key: string, path: Set<string>): boolean => {
    if (key in visibility) {
      return visibility[key];
    }
    const rule = options[key]?.visible_if as VisibleIfRule | undefined;
    const { name: parent, keys } = splitVisibleIfField(rule?.field, options);
    const operator = rule?.operator || 'in';
    let result: boolean;
    if (!rule) {
      result = true;
    } else if (!parent || path.has(parent)) {
      // Unknown references and cycles are rejected when the offering is
      // saved; treat them as hidden rather than looping.
      result = false;
    } else if (operator === 'not_empty') {
      // Only a whole option is checked for a value, never a key inside one.
      result =
        keys.length === 0 &&
        isVisible(parent, new Set([...path, key])) &&
        !hasNoValueForVisibility(currentValues[parent]);
    } else if (operator !== 'in') {
      result = false;
    } else if (keys.length > 0) {
      // A key inside a structured option, such as a cluster's Longhorn flag.
      result =
        isStructuredOption(options[parent]) &&
        isVisible(parent, new Set([...path, key])) &&
        nestedValueMatches(
          getNestedValue(currentValues[parent], keys),
          rule.values || [],
        );
    } else {
      result =
        isVisible(parent, new Set([...path, key])) &&
        optionValueMatches(
          options[parent],
          currentValues[parent],
          rule.values || [],
        );
    }
    visibility[key] = result;
    return result;
  };

  Object.keys(options).forEach((key) => {
    if (!isVisible(key, new Set([key]))) {
      hidden.add(key);
    }
  });
  return hidden;
};

/** Returns `values` without the entries of hidden options. */
export const omitHiddenOptionValues = <T extends Record<string, any>>(
  options: OptionsMap | undefined,
  values: T,
  hidden: Set<string> = getHiddenOptionKeys(options, values),
): T => {
  if (!values || hidden.size === 0) {
    return values;
  }
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => !hidden.has(key)),
  ) as T;
};
