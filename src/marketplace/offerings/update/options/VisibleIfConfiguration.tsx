import { PlusIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Field, useForm, useFormState } from 'react-final-form';
import { OfferingOptions } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { FormGroup } from '@/form';
import { FieldError } from '@/form/FieldError';
import { Select } from '@/form/select';
import { translate } from '@/i18n';
import {
  getVisibleIfSource,
  isNotEmptyRule,
} from '@/marketplace/common/optionVisibility';
import { RemovalActionButton } from '@/table/RemovalActionButton';

import { canCheckVisibleIfValues, getVisibleIfCandidates } from './validation';

interface VisibleIfConfigurationProps {
  options?: OfferingOptions;
  /** Key of the edited option; omitted when a new option is being added. */
  optionKey?: string;
}

// Shown straight away: the selects never blur, so `touched` stays false.
const RuleError: FC<{ name: string }> = ({ name }) => (
  <Field
    name={name}
    subscription={{ error: true }}
    render={({ meta }) =>
      meta.error ? <FieldError error={meta.error} /> : null
    }
  />
);

const getBooleanChoices = () => [
  { value: true, label: translate('Checked') },
  { value: false, label: translate('Unchecked') },
];

const ValuesField: FC<{ parent: any }> = ({ parent }) => {
  if (parent.type === 'boolean') {
    const choices = getBooleanChoices();
    return (
      <Field
        name="visible_if.values"
        render={({ input }) => (
          <Select
            value={choices.filter((choice) =>
              (input.value || []).includes(choice.value),
            )}
            onChange={(choice: any) =>
              input.onChange(choice ? [choice.value] : [])
            }
            options={choices}
            placeholder={translate('Select value...')}
            isClearable={false}
          />
        )}
      />
    );
  }
  const choices = (parent.choices || []).map((choice: string) => ({
    value: choice,
    label: choice,
  }));
  return (
    <Field
      name="visible_if.values"
      render={({ input }) => (
        <Select
          value={choices.filter((choice) =>
            (input.value || []).includes(choice.value),
          )}
          onChange={(selected: any) =>
            input.onChange((selected || []).map((choice) => choice.value))
          }
          options={choices}
          placeholder={translate('Select values...')}
          isMulti
        />
      )}
    />
  );
};

/**
 * The fixed condition of a rule on an option that has no values to pick
 * from, such as a text or a resource reference: it must have a value.
 */
const HasValueCondition: FC = () => {
  const choice = { value: 'not_empty', label: translate('Has a value') };
  return (
    <Select
      value={choice}
      options={[choice]}
      aria-label={translate('Condition')}
      isDisabled
      isClearable={false}
    />
  );
};

/**
 * "Show only when" rule of an offering option: the option is shown to the
 * customer only when an earlier boolean or select option has one of the
 * chosen values, or when an earlier option of another type has a value.
 */
export const VisibleIfConfiguration: FC<VisibleIfConfigurationProps> = ({
  options,
  optionKey,
}) => {
  const form = useForm();
  const { values } = useFormState({ subscription: { values: true } });
  const rule = values.visible_if;

  const candidates = useMemo(
    () => getVisibleIfCandidates(options, optionKey),
    [options, optionKey],
  );
  const fieldChoices = useMemo(
    () =>
      candidates.map((key) => ({
        value: key,
        label: getVisibleIfSource(key, options?.options)?.label || key,
      })),
    [candidates, options],
  );

  if (!rule && candidates.length === 0) {
    return null;
  }

  const parent = getVisibleIfSource(rule?.field, options?.options);

  return (
    <FormGroup
      group
      label={translate('Show only when')}
      description={
        rule ? (
          <>
            {translate("Hidden answers aren't saved.")}
            {values.required ? (
              <> {translate('Required only while visible.')}</>
            ) : null}
          </>
        ) : (
          translate(
            'Show this option only when an earlier option has a value, or one of the values you pick.',
          )
        )
      }
    >
      {rule ? (
        <div className="flex gap-2 items-start">
          <div className="flex-1 min-w-0">
            <Field
              name="visible_if.field"
              render={({ input }) => (
                <Select
                  value={
                    fieldChoices.find(
                      (choice) => choice.value === input.value,
                    ) || null
                  }
                  onChange={(choice: any) => {
                    form.batch(() => {
                      input.onChange(choice?.value);
                      form.change('visible_if.values', []);
                      // An option without values to pick from can only be
                      // checked for having one.
                      form.change(
                        'visible_if.operator',
                        canCheckVisibleIfValues(choice?.value, options)
                          ? undefined
                          : 'not_empty',
                      );
                    });
                  }}
                  options={fieldChoices}
                  aria-label={translate('Option')}
                  placeholder={translate('Select option...')}
                  isClearable={false}
                />
              )}
            />
            <RuleError name="visible_if.field" />
          </div>
          <div className="flex-1 min-w-0">
            {isNotEmptyRule(rule) ? (
              <HasValueCondition />
            ) : parent ? (
              <>
                <ValuesField parent={parent} />
                <RuleError name="visible_if.values" />
              </>
            ) : null}
          </div>
          <div className="shrink-0">
            <RemovalActionButton
              action={() => form.change('visible_if', undefined)}
              tooltip={translate('Remove rule')}
              // Square at the selects' own height, so the rule stays one row.
              className="h-[40px] w-[40px]"
            />
          </div>
        </div>
      ) : (
        // Same control the other in-dialog row adders use (checklist answer
        // options, cascade steps): compact, text-primary, plus icon.
        <BaseButton
          size="sm"
          onClick={() =>
            form.change('visible_if', { field: undefined, values: [] })
          }
          label={translate('Add rule')}
          iconNode={<PlusIcon weight="bold" />}
          variant="text-primary"
        />
      )}
    </FormGroup>
  );
};
