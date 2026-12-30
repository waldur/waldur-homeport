import { ComponentType } from 'react';
import {
  DateField,
  NumberField,
  SelectField,
  SelectMultiBooleanGroup,
  StringField,
  SwitchField,
  TextField,
  TimeSelectField,
} from 'waldur-form';

import { formatIntField, parseIntField } from '../../plan/amounts';
import { validateCidrValue } from '../cidrOptions';
import {
  getFormulaValidator,
  getMultiplierValidator,
} from '../optionValidators';
import { MissingOption, OfferingOptionsLike } from '../requiredOptions';

import { CidrOptionField } from './CidrOptionField';
import { ComponentMultiplierField } from './ComponentMultiplierField';
import { ConditionalCascadeField } from './ConditionalCascadeField';
import {
  ComponentFormulaField,
  componentFormulaParams,
  ComponentSumField,
} from './DerivedLimitFields';
import { ModelSelectionField } from './ModelSelectionField';

/** The field of an option, and the props it is rendered with. */
export interface OptionFieldSpec {
  OptionField: ComponentType<any>;
  /**
   * `hideLabel` and `hideError` are for fields that show their own label or
   * errors; `key` starts the field afresh when it changes.
   */
  params: Record<string, any>;
  /**
   * `params.validate` is checked along with Required and the rules set on the
   * option. Without this, it is the field's only check.
   */
  withFormRules?: boolean;
}

/** Fields an app adds for the option types this package has none for. */
export type OptionFieldRegistry = Record<
  string,
  (option: any, key: string) => OptionFieldSpec
>;

// Types with no field of their own: a line of text.
const TEXT_LINE_TYPES = ['string', 'money', 'html_text'];

const getGenericOptionField = (option, key: string): OptionFieldSpec | null => {
  let OptionField: ComponentType<any> = StringField;
  let params: Record<string, any> = {};
  let withFormRules = false;
  switch (option.type) {
    case 'text':
      OptionField = TextField;
      break;
    case 'select_string':
      OptionField = SelectField;
      params = {
        options: option.choices.map((item) => ({
          label: item,
          value: item,
        })),
        noUpdateOnBlur: true,
        simpleValue: true,
      };
      break;
    case 'select_string_multi':
      OptionField = SelectMultiBooleanGroup;
      params = {
        options: option.choices,
      };
      break;
    case 'boolean':
      OptionField = SwitchField;
      params = {
        hideLabel: true,
        description: option.help_text,
        tooltip: '',
      };
      break;
    case 'integer':
      OptionField = NumberField;
      params = {
        parse: parseIntField,
        format: formatIntField,
      };
      break;
    case 'date':
      OptionField = DateField;
      break;
    case 'time':
      OptionField = TimeSelectField;
      break;
    case 'conditional_cascade':
      OptionField = ConditionalCascadeField;
      params = {
        field: option,
      };
      break;
    case 'component_multiplier':
      OptionField = ComponentMultiplierField;
      params = {
        field: option,
        validate: getMultiplierValidator(option),
      };
      withFormRules = true;
      break;
    case 'component_formula':
      OptionField = ComponentFormulaField;
      params = {
        ...componentFormulaParams,
        field: option,
        validate: getFormulaValidator(option, key),
      };
      withFormRules = true;
      break;
    case 'component_sum':
      OptionField = ComponentSumField;
      params = {
        field: option,
      };
      break;
    case 'cidr':
      OptionField = CidrOptionField;
      params = {
        // Shown by the field: a list's rows never blur it.
        hideError: true,
        field: option,
        validate: (value) =>
          validateCidrValue(value, option.default_configs, option.required),
      };
      withFormRules = true;
      break;
    default:
      if (!TEXT_LINE_TYPES.includes(option.type)) {
        return null;
      }
  }
  return { OptionField, params, withFormRules };
};

/** The field of an option; null for a type neither known here nor in `fields`. */
export const getOptionField = (
  option,
  key: string,
  fields: OptionFieldRegistry = {},
  allModelsOption?: string,
): OptionFieldSpec | null => {
  if (key === allModelsOption) {
    return {
      OptionField: ModelSelectionField,
      params: { options: option.choices },
    };
  }
  return Object.prototype.hasOwnProperty.call(fields, option.type)
    ? fields[option.type](option, key)
    : getGenericOptionField(option, key);
};

/**
 * The options of an offering neither this package nor `fields` has a field
 * for. `OptionsForm` asks for them as a line of text, which the server may
 * refuse: a form that cannot do better sends the user elsewhere.
 */
export const getUnsupportedOptions = (
  options: OfferingOptionsLike | null | undefined,
  {
    fields,
    omittedTypes = [],
    allModelsOption,
  }: {
    fields?: OptionFieldRegistry;
    /** Types the form does not ask for. */
    omittedTypes?: string[];
    allModelsOption?: string;
  } = {},
): MissingOption[] =>
  (options?.order ?? [])
    .filter((key) => {
      const option = options.options?.[key];
      return (
        option &&
        !omittedTypes.includes(option.type) &&
        !getOptionField(option, key, fields, allModelsOption)
      );
    })
    .map((key) => ({ key, label: options.options[key].label || key }));
