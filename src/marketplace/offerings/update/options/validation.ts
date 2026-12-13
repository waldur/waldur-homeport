import { OfferingOptions } from 'waldur-js-client';

import { translate } from '@/i18n';
import { validateCidrPolicy } from '@/marketplace/common/cidrOptions';
import { validateIpsecPolicy } from '@/marketplace/common/ipsecVpn';
import {
  getOptionPatternValidator,
  isPatternFieldType,
  isValidOptionPattern,
  MAX_PATTERN_LENGTH,
} from '@/marketplace/common/optionPattern';
import {
  getStructuredVisibleIfFields,
  getVisibleIfSource,
  isNotEmptyFieldType,
  isNotEmptyRule,
  isVisibleIfFieldType,
  splitVisibleIfField,
  VisibleIfRule,
} from '@/marketplace/common/optionVisibility';
import { validateSecretPolicy } from '@/marketplace/common/secretOptions';

import { getCidrOptionCandidates } from './constants';

export interface OptionFormContext {
  /** The offering's `options` or `resource_options` being edited. */
  options?: OfferingOptions;
  /** Key of the edited option; omitted when a new option is being added. */
  optionKey?: string;
  /**
   * The offering's order options, when resource options are edited: a
   * resource IPsec option may keep clear of an order cidr option.
   */
  orderOptions?: OfferingOptions;
}

/**
 * Options that a visibility rule of `optionKey` may refer to: those that come
 * earlier in `order`, other than a sum or a secret. A boolean or a select can
 * be checked for given values; any of them but a boolean for having a value.
 * A new option is appended to the end, so every existing option comes before
 * it.
 */
export const getVisibleIfCandidates = (
  options: OfferingOptions | undefined,
  optionKey?: string,
): string[] => {
  const order = options?.order || [];
  const position = optionKey === undefined ? -1 : order.indexOf(optionKey);
  const earlier = (position === -1 ? order : order.slice(0, position)).filter(
    (key) => key !== optionKey,
  );
  return [
    ...earlier.filter((key) => {
      const type = options?.options?.[key]?.type;
      return isVisibleIfFieldType(type) || isNotEmptyFieldType(type);
    }),
    // Keys inside an earlier cluster option, such as its Longhorn flag.
    ...getStructuredVisibleIfFields(options?.options, earlier),
  ];
};

/**
 * Whether a rule on `field` can check for given values: the field is a
 * boolean or a select, or a key inside a cluster option. Any other field can
 * only be checked for having a value.
 */
export const canCheckVisibleIfValues = (
  field: string | undefined,
  options: OfferingOptions | undefined,
) => isVisibleIfFieldType(getVisibleIfSource(field, options?.options)?.type);

/** Options whose "Show only when" rule refers to `optionKey`. */
export const getDependentOptions = (
  options: OfferingOptions | undefined,
  optionKey: string,
) =>
  Object.entries(options?.options || {})
    .filter(
      ([, option]) =>
        option?.visible_if &&
        splitVisibleIfField(option.visible_if.field, options?.options).name ===
          optionKey,
    )
    .map(([key, option]) => ({ key, option }));

export const formatDependentOptionsError = (
  dependents: ReturnType<typeof getDependentOptions>,
) =>
  translate('Remove the "Show only when" rule from: {options} first.', {
    options: dependents
      .map(({ key, option }) => option.label || key)
      .join(', '),
  });

const parseChoices = (choices) =>
  typeof choices === 'string'
    ? choices
        .split(',')
        .map((choice) => choice.trim())
        .filter((choice) => choice.length > 0)
    : choices || [];

/**
 * Dependent options whose rules would no longer be valid if the edited option
 * got the type and choices in `values`.
 */
const getBrokenDependents = (values, context: OptionFormContext) => {
  if (context.optionKey === undefined) {
    return [];
  }
  const type = values.type?.value;
  const choices = parseChoices(values.choices);
  return getDependentOptions(context.options, context.optionKey).filter(
    ({ option }) => {
      // A rule on a key inside this option needs it to stay a cluster option.
      if (option.visible_if.field !== context.optionKey) {
        return type !== 'k8s_cluster_config';
      }
      if (isNotEmptyRule(option.visible_if as VisibleIfRule)) {
        return !isNotEmptyFieldType(type);
      }
      const ruleValues = option.visible_if.values || [];
      if (type === 'boolean') {
        return !ruleValues.every((value) => typeof value === 'boolean');
      }
      if (isVisibleIfFieldType(type)) {
        return !ruleValues.every(
          (value) => typeof value === 'string' && choices.includes(value),
        );
      }
      return true;
    },
  );
};

/** Mirrors `OfferingOptionsSerializer._validate_visible_if` in mastermind. */
const validateVisibleIf = (
  rule: Partial<VisibleIfRule> | undefined,
  context: OptionFormContext,
) => {
  if (!rule) {
    return undefined;
  }
  if (!rule.field) {
    return { field: translate('Select the option this one depends on.') };
  }
  if (
    !getVisibleIfCandidates(context.options, context.optionKey).includes(
      rule.field,
    )
  ) {
    return {
      field: translate(
        'The option must be an earlier option that can decide whether this one is shown.',
      ),
    };
  }
  if (isNotEmptyRule(rule)) {
    // Only a whole option is checked for a value, not a key inside one.
    if (splitVisibleIfField(rule.field, context.options.options).keys.length) {
      return {
        field: translate(
          'Only a whole option can be checked for having a value.',
        ),
      };
    }
    if (
      !isNotEmptyFieldType(
        getVisibleIfSource(rule.field, context.options.options)?.type,
      )
    ) {
      return {
        field: translate(
          'A boolean option can only be checked for given values.',
        ),
      };
    }
    return undefined;
  }
  if (!canCheckVisibleIfValues(rule.field, context.options)) {
    return {
      field: translate(
        'Only a boolean or select option can be checked for given values.',
      ),
    };
  }
  const values = rule.values || [];
  if (values.length === 0) {
    return { values: translate('Select at least one value.') };
  }
  const parent = getVisibleIfSource(rule.field, context.options.options);
  const valid =
    parent.type === 'boolean'
      ? values.every((value) => typeof value === 'boolean')
      : values.every(
          (value) =>
            typeof value === 'string' && (parent.choices || []).includes(value),
        );
  if (!valid) {
    return {
      values: translate('Values must be valid for the selected option.'),
    };
  }
  return undefined;
};

/**
 * Mirrors `OptionFieldSerializer._validate_pattern` in mastermind. Patterns
 * that only Python can compile are rejected too, so that the order form can
 * repeat the check.
 */
const validatePattern = (values) => {
  if (!isPatternFieldType(values.type?.value)) {
    return {};
  }
  const { pattern, pattern_error } = values;
  if (!pattern) {
    return pattern_error
      ? { pattern_error: translate('Set a validation pattern first.') }
      : {};
  }
  if (pattern.length > MAX_PATTERN_LENGTH) {
    return {
      pattern: translate('Pattern must be at most {max} characters long.', {
        max: MAX_PATTERN_LENGTH,
      }),
    };
  }
  if (!isValidOptionPattern(pattern)) {
    return { pattern: translate('Invalid regular expression.') };
  }
  if (values.default) {
    // The pattern describes the part the user types, so a prefix or suffix
    // already in the default is left out of the match.
    const error = getOptionPatternValidator({
      type: values.type.value,
      pattern,
      transform: values.transform,
    })(values.default);
    if (error) {
      return {
        default: translate('The default value does not match the pattern.'),
      };
    }
  }
  return {};
};

export const validateOptionForm = (values, context: OptionFormContext = {}) => {
  const errors: any = {};
  if (values.type?.value === 'storage_folder_manager') {
    const soft = values.storage_folder_config?.inode_soft_multiplier;
    const hard = values.storage_folder_config?.inode_hard_multiplier;
    if (soft && hard && parseFloat(hard) < parseFloat(soft)) {
      if (!errors.storage_folder_config) {
        errors.storage_folder_config = {};
      }
      errors.storage_folder_config.inode_hard_multiplier = translate(
        'Hard inode multiplier cannot be less than soft inode multiplier',
      );
    }
  }
  // Options are keyed by internal name: a second one would replace the first.
  if (
    values.name &&
    values.name !== context.optionKey &&
    context.options?.options?.[values.name]
  ) {
    errors.name = translate(
      'An option with this internal name already exists.',
    );
  }
  const brokenDependents = getBrokenDependents(values, context);
  if (brokenDependents.length > 0) {
    // Not a registered field: OptionForm shows it above the submit button.
    errors.dependents = formatDependentOptionsError(brokenDependents);
  }
  const visibleIfErrors = validateVisibleIf(values.visible_if, context);
  if (visibleIfErrors) {
    errors.visible_if = visibleIfErrors;
  }
  Object.assign(errors, validatePattern(values));
  const policyErrors =
    values.type?.value === 'cidr'
      ? validateCidrPolicy(values.default_configs)
      : values.type?.value === 'ipsec_vpn_config'
        ? validateIpsecPolicy(
            values.default_configs,
            getCidrOptionCandidates(context.options, context.orderOptions).map(
              (candidate) => candidate.value,
            ),
          )
        : values.type?.value === 'secret'
          ? validateSecretPolicy(values.default_configs)
          : undefined;
  if (policyErrors) {
    errors.default_configs = policyErrors;
  }
  return errors;
};
