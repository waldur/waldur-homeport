import { OfferingOptions } from 'waldur-js-client';

import { translate } from '@/i18n';
import {
  getOptionGroup,
  getOptionGroupKeys,
} from '@/marketplace/common/optionGroups';
import { splitVisibleIfField } from '@/marketplace/common/optionVisibility';

export type OptionsType = 'options' | 'resource_options';

export type MoveDirection = 'up' | 'down';

const getRuleParent = (
  options: OfferingOptions['options'] | undefined,
  key: string,
): string | undefined => {
  const field = options?.[key]?.visible_if?.field;
  return field ? splitVisibleIfField(field, options).name : undefined;
};

/**
 * `data` with the `order` the server stores for it: each key once, keys
 * naming no option dropped, and options missing from `order` after it, by
 * key, each after the option its rule depends on. Mirrors
 * `normalize_options_order` in mastermind, so a move is checked against the
 * order the server will check.
 */
export const normalizeOptionsOrder = (
  data: OfferingOptions | undefined,
): OfferingOptions | undefined => {
  const options = data?.options;
  if (!options) {
    return data;
  }
  const order: string[] = [];
  const placed = new Set<string>();
  (data.order || []).forEach((key) => {
    if (key in options && !placed.has(key)) {
      order.push(key);
      placed.add(key);
    }
  });
  const place = (key: string, visiting: Set<string>) => {
    if (placed.has(key) || visiting.has(key)) {
      return;
    }
    visiting.add(key);
    const parent = getRuleParent(options, key);
    if (parent) {
      place(parent, visiting);
    }
    order.push(key);
    placed.add(key);
  };
  Object.keys(options)
    .filter((key) => !placed.has(key))
    .sort()
    .forEach((key) => place(key, new Set()));
  return { ...data, order };
};

/**
 * The option keys in the order the editor lists them. Order inputs are listed
 * by group, then by their place in `order`, as the order form shows them: a
 * step per group. Resource options have no groups and keep `order`.
 */
export const getOptionRowKeys = (
  data: OfferingOptions | undefined,
  type: OptionsType,
): string[] => {
  const normalized = normalizeOptionsOrder(data);
  if (type !== 'options') {
    return [...(normalized?.order || [])];
  }
  // The order form's steps, each with its inputs in `order`.
  return getOptionGroupKeys(normalized).flatMap(({ keys }) => keys);
};

/**
 * Options whose "Show only when" rule the server refuses for `order`: the
 * option it depends on is missing or does not come before it. Mirrors the
 * checks of `OfferingOptionsSerializer._validate_visible_if` in mastermind.
 */
const getRuleViolations = (
  order: string[],
  options: OfferingOptions['options'] | undefined,
): Array<{ child: string; parent?: string }> => {
  const positions = new Map(order.map((key, index) => [key, index]));
  return Object.entries(options || {}).flatMap(([child, option]) => {
    if (!option?.visible_if?.field) {
      return [];
    }
    const parent = getRuleParent(options, child);
    if (!parent) {
      return [{ child }];
    }
    return positions.get(parent) < positions.get(child)
      ? []
      : [{ child, parent }];
  });
};

const getLabel = (data: OfferingOptions | undefined, key: string) =>
  data?.options?.[key]?.label || key;

/**
 * Where moving `key` one row up or down puts it: the new `order`, or why the
 * move is not offered. The option moves past the next row of the editor, which
 * for an order input is the next input of its group; every other key keeps
 * its place relative to the rest. The server checks every rule on each save,
 * so a move is offered only when the whole new order passes.
 */
export const getMoveResult = (
  data: OfferingOptions | undefined,
  type: OptionsType,
  key: string,
  direction: MoveDirection,
):
  | { order: string[]; reason?: undefined }
  | { order?: undefined; reason: string } => {
  const normalized = normalizeOptionsOrder(data);
  const rows = getOptionRowKeys(normalized, type);
  const index = rows.indexOf(key);
  const neighbour = rows[direction === 'up' ? index - 1 : index + 1];
  const sameGroup =
    type !== 'options' ||
    (neighbour !== undefined &&
      getOptionGroup(data?.options?.[neighbour]) ===
        getOptionGroup(data?.options?.[key]));
  if (index === -1 || neighbour === undefined || !sameGroup) {
    if (type === 'options') {
      return {
        reason:
          direction === 'up'
            ? translate('This is the first input of its group.')
            : translate('This is the last input of its group.'),
      };
    }
    return {
      reason:
        direction === 'up'
          ? translate('This is the first option.')
          : translate('This is the last option.'),
    };
  }

  const order = (normalized?.order || []).filter((item) => item !== key);
  const at = order.indexOf(neighbour) + (direction === 'up' ? 0 : 1);
  order.splice(at, 0, key);

  const violations = getRuleViolations(order, data?.options);
  if (violations.length === 0) {
    return { order };
  }
  const own = violations.find(({ child }) => child === key);
  if (own?.parent) {
    return {
      reason: translate(
        'It must stay after {option}, which its "Show only when" rule depends on.',
        { option: getLabel(data, own.parent) },
      ),
    };
  }
  const dependent = violations.find(({ parent }) => parent === key);
  if (dependent) {
    return {
      reason: translate(
        'It must stay before {option}, whose "Show only when" rule depends on it.',
        { option: getLabel(data, dependent.child) },
      ),
    };
  }
  // A rule the saved order already breaks: the server refuses every order
  // that keeps it broken.
  const [broken] = violations;
  return {
    reason: broken.parent
      ? translate(
          'Fix the "Show only when" rule of {option} first: the input it depends on must come before it.',
          { option: getLabel(data, broken.child) },
        )
      : translate(
          'Fix the "Show only when" rule of {option} first: the input it depends on no longer exists.',
          { option: getLabel(data, broken.child) },
        ),
  };
};
