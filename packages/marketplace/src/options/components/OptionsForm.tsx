import { Fragment, ReactNode, useCallback, useEffect, useMemo } from 'react';
import { Field, useForm, useFormState } from 'react-final-form';
import {
  FormFieldError,
  FormGroup,
  StringField,
  SwitchField,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { OfferingOptions, OptionGroupEnum } from 'waldur-js-client';

import { ALL_MODELS } from '../modelSelection';
import { getOptionGroup } from '../optionGroups';
import { isProvidedSecret } from '../optionRequired';
import { buildOptionValidator } from '../optionValidators';
import { getHiddenOptionKeys } from '../optionVisibility';

import {
  getOptionField,
  OptionFieldRegistry,
  OptionFieldSpec,
} from './optionFields';
import { OptionTransformPreview } from './OptionTransformPreview';

// One array for every render: react-final-form registers the field again
// whenever its initialValue changes identity.
const ORDERED_MODELS_INITIAL = [ALL_MODELS];

const validateOrderedModels = (value: unknown) =>
  Array.isArray(value) && !value.length
    ? translate('Choose at least one model, or All models.')
    : undefined;

const TEXT_LINE: OptionFieldSpec = { OptionField: StringField, params: {} };

export interface OptionsFormProps {
  options: OfferingOptions;
  // The option that holds the resource's model selection, which also offers
  // All models (getAllModelsOption). An order sends ["*"] for it as well.
  allModelsOption?: string;
  // An order: the model selection starts on All models, and an empty one is
  // refused, so unticking everything cannot order a resource without models.
  // Not for edits of several resources at once, where an untouched field
  // must stay unset.
  orderForm?: boolean;
  // Only the inputs of this group, on the order form's step for it. Which
  // inputs are hidden is still worked out over all of them, as a rule may
  // refer to an input of another group.
  group?: OptionGroupEnum;
  // The fields of the types this package has none for.
  fields?: OptionFieldRegistry;
  // Types this form does not ask for: their options are left out.
  omittedTypes?: string[];
  // Shown in place of an option whose type has no field, such as a link to
  // where it can be answered. It has no check, so it does not hold back a
  // submission, not even when required. Without this, it is a line of text.
  renderUnsupported?: (option: any, key: string) => ReactNode;
}

/** The inputs of an offering's options, kept in the form's `attributes`. */
export const OptionsForm = ({
  options,
  allModelsOption,
  orderForm,
  group,
  fields,
  omittedTypes,
  renderUnsupported,
}: OptionsFormProps) => {
  const { values } = useFormState({ subscription: { values: true } });
  const form = useForm();

  const hiddenKeys = useMemo(
    () => getHiddenOptionKeys(options.options, values?.attributes),
    [options.options, values?.attributes],
  );

  // Hidden options must not keep a value: clear it as soon as the option is
  // hidden, so that ticking a box back on starts from an empty follow-up.
  // The key is a string so that the effect only re-runs when the set changes.
  const inGroup = useCallback(
    (key: string) => !group || getOptionGroup(options.options?.[key]) === group,
    [options.options, group],
  );
  // Cleared: every input of the group, also one missing from the order.
  const ownKeys = useMemo(
    () => Object.keys(options.options || {}).filter(inGroup),
    [options.options, inGroup],
  );
  // Shown: the group's inputs in the provider's order.
  const shownKeys = useMemo(
    () => (options.order || []).filter(inGroup),
    [options.order, inGroup],
  );
  // Each group's step clears its own inputs only.
  const hiddenWithValues = [...hiddenKeys]
    .filter((key) => ownKeys.includes(key))
    .filter((key) => values?.attributes?.[key] !== undefined)
    .sort()
    .join('\n');
  useEffect(() => {
    if (!hiddenWithValues) {
      return;
    }
    form.batch(() => {
      hiddenWithValues.split('\n').forEach((key) => {
        form.change(`attributes.${key}`, undefined);
      });
    });
  }, [form, hiddenWithValues]);

  return (
    <>
      {options.order &&
        shownKeys.map((key) => {
          const option = options.options[key];
          if (!option || hiddenKeys.has(key)) {
            return null;
          }
          if (omittedTypes?.includes(option.type)) {
            return null;
          }
          const spec = getOptionField(option, key, fields, allModelsOption);
          if (!spec && renderUnsupported) {
            return (
              <Fragment key={key}>{renderUnsupported(option, key)}</Fragment>
            );
          }
          const { OptionField, params, withFormRules } = spec ?? TEXT_LINE;

          const orderedModels = orderForm && key === allModelsOption;

          // Build validator with cross-field support
          const validateFn = buildOptionValidator(
            option,
            options,
            values,
            orderedModels ? validateOrderedModels : params.validate,
            hiddenKeys,
            key,
          );

          // Fields that render their own heading opt out of the whole
          // `FormGroup` label row: passing only `label={false}` would still
          // leave the required marker and the help tooltip behind.
          const hideLabel = Boolean(params.hideLabel);

          return (
            <FormGroup
              key={key}
              label={hideLabel ? undefined : option.label}
              help={hideLabel ? undefined : option.help_text}
              helpEnd
              required={
                hideLabel || isProvidedSecret(option)
                  ? undefined
                  : option.required
              }
            >
              {(() => {
                const { key: remountKey, ...fieldParams } = params;
                // The range and formula checks are part of validateFn, with
                // Required and the cross-field rules; passed on their own they
                // would replace them.
                if (withFormRules) {
                  delete fieldParams.validate;
                }
                return (
                  <Field
                    key={remountKey}
                    name={`attributes.${key}`}
                    component={OptionField}
                    validate={validateFn}
                    {...fieldParams}
                    {...(orderedModels
                      ? { initialValue: ORDERED_MODELS_INITIAL }
                      : {})}
                    {...(OptionField === SwitchField
                      ? { label: option.label, description: option.help_text }
                      : {})}
                  />
                );
              })()}
              {!params.hideError && (
                <FormFieldError name={`attributes.${key}`} />
              )}
              <OptionTransformPreview
                option={option}
                name={`attributes.${key}`}
              />
            </FormGroup>
          );
        })}
    </>
  );
};
