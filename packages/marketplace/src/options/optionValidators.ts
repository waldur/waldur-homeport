import { composeValidators, required } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

import {
  getComponentsByType,
  getDerivedLimitBoundsError,
  getFormulaInputError,
} from './derivedLimits';
import {
  AttributeValidator,
  greaterThanField,
  greaterThanOrEqualField,
  lessThanField,
  lessThanOrEqualField,
} from './fieldComparison';
import { getOptionPatternValidator } from './optionPattern';
import { isRequiredOptionInput } from './optionRequired';
import { getOptionTransformValidator } from './optionTransform';

// The server checks the same bounds and formulas; checking here says why
// before the customer submits.
export const getFormulaValidator = (option, name) => (value, allValues?) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  // The server takes whole numbers; a decimal must not be truncated silently.
  if (!Number.isInteger(value)) {
    return translate('Enter a whole number.');
  }
  if (option.min != null && value < option.min) {
    return translate('Ensure this value is greater than or equal to {min}.', {
      min: option.min,
    });
  }
  if (option.max != null && value > option.max) {
    return translate('Ensure this value is less than or equal to {max}.', {
      max: option.max,
    });
  }
  const formulaError = getFormulaInputError(option, value);
  if (formulaError) {
    return formulaError;
  }
  // The limits it derives must fit their components, or the server refuses
  // them on rows the customer cannot edit.
  const offering = allValues?.offering;
  if (!offering) {
    return undefined;
  }
  // On an existing resource (the option dialog) the other inputs and the
  // limits kept when underivable come with the form, as the server uses them.
  return getDerivedLimitBoundsError(
    offering.options?.options,
    { ...allValues.derivedInputs, ...allValues.attributes, [name]: value },
    allValues.limits,
    getComponentsByType(offering.components),
    allValues.derivedFallback,
    allValues.derivedFloors,
  );
};

// The multiplier field keeps every keystroke and only pulls an out-of-range
// value back when the field is left, so the bounds are checked here as well:
// the form, not a blur handler, is what holds a submission back. Wording and
// shape follow getFormulaValidator, the other numeric option field.
export const getMultiplierValidator = (option) => (value) => {
  const config = option.component_multiplier_config;
  if (!config || value === undefined || value === null || value === '') {
    return undefined;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
    return translate('Enter a whole number.');
  }
  if (config.min_limit != null && amount < config.min_limit) {
    return translate('Ensure this value is greater than or equal to {min}.', {
      min: config.min_limit,
    });
  }
  if (config.max_limit != null && amount > config.max_limit) {
    return translate('Ensure this value is less than or equal to {max}.', {
      max: config.max_limit,
    });
  }
  return undefined;
};

const VALIDATOR_MAPPING = {
  gt: greaterThanField,
  gte: greaterThanOrEqualField,
  lt: lessThanField,
  lte: lessThanOrEqualField,
};

/**
 * Builds a validator function for an option field, including cross-field validation.
 * @param option - The option field configuration
 * @param options - All options (to get labels for target fields)
 * @param allValues - All form values for cross-field validation
 * @param customValidator - Optional custom validator from params
 * @param hiddenKeys - Options hidden by their `visible_if` rules
 * @param key - Key of `option`, needed to tell whether it is hidden
 */
export const buildOptionValidator = (
  option: any,
  options: any,
  allValues: Record<string, any>,
  customValidator?: (value: any) => any,
  hiddenKeys?: ReadonlySet<string>,
  key?: string,
) => {
  // A hidden option has no value and is never required.
  if (key !== undefined && hiddenKeys?.has(key)) {
    return undefined;
  }

  const validators: Array<(value: any) => any> = [];

  // Add custom validator if provided (e.g., K8s config validator)
  if (customValidator) {
    validators.push(customValidator);
  }

  // Boolean fields skip `required`: an unchecked switch is undefined, which
  // `required` rejects, silently blocking submission.
  if (isRequiredOptionInput(option)) {
    validators.push(required);
  }

  const patternValidator = getOptionPatternValidator(option);
  if (patternValidator) {
    validators.push(patternValidator);
  }

  const transformValidator = getOptionTransformValidator(option);
  if (transformValidator) {
    validators.push(transformValidator);
  }

  // Add cross-field validators
  if (option.validators && Array.isArray(option.validators)) {
    option.validators.forEach((validator: AttributeValidator) => {
      if (hiddenKeys?.has(validator.target_field)) {
        return;
      }
      const targetOption = options.options?.[validator.target_field];
      const targetLabel = targetOption?.label;

      const validatorFn = VALIDATOR_MAPPING[validator.type];
      if (validatorFn) {
        validators.push(
          validatorFn(validator.target_field, allValues, targetLabel),
        );
      }
    });
  }

  if (validators.length === 0) {
    return undefined;
  }

  if (validators.length === 1) {
    return validators[0];
  }

  return composeValidators(...validators);
};
