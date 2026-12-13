import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useCallback, useMemo } from 'react';
import { FieldArray } from 'react-final-form-arrays';
import { required, BooleanGroup, NumberGroup, SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, FormFieldset, FormLegend, FormText } from 'waldur-ui';

import { useAnsweredLock } from './answeredLock';
import { canBeUniqueColumn, canTotalColumn, GroupChild } from './columnRules';
import { toHexUuid } from './groupColumnRules';
import { ChecklistQuestionForm } from './types';

const toOption = (child: GroupChild) => ({
  value: toHexUuid(child.uuid) ?? child.uuid,
  label: child.description,
});

// The backend refuses a total below 0; the field's min only guides input.
const validateMaximum = (value: unknown) =>
  required(value) ??
  (Number(value) >= 0 ? undefined : translate('Enter a number of at least 0.'));

/**
 * The rules a repeating group holds its rows to across rows: a limit on the
 * sum of a number question (`column_totals`) and questions whose answers
 * differ from row to row (`unique_columns`). Both name the group's own
 * questions, so they are set once the group has some.
 */
export const QuestionGroupRuleFields = ({
  values,
  groupChildren,
}: {
  values: ChecklistQuestionForm;
  groupChildren: GroupChild[];
}) => {
  const lock = useAnsweredLock();
  const numberChildren = useMemo(
    () => groupChildren.filter((child) => child.question_type === 'number'),
    [groupChildren],
  );
  // A number whose answers may be negative is listed but cannot be picked:
  // the server refuses a total on it.
  const totalOptions = useMemo(
    () =>
      numberChildren.map((child) =>
        canTotalColumn(child)
          ? toOption(child)
          : {
              ...toOption(child),
              label: translate(
                '{question} (set its minimum value to 0 or more first)',
                {
                  question: child.description,
                },
              ),
              isDisabled: true,
            },
      ),
    [numberChildren],
  );
  const uniqueOptions = useMemo(
    () => groupChildren.filter(canBeUniqueColumn).map(toOption),
    [groupChildren],
  );
  // A total names a number question of the group whose answers are at least
  // 0, and each question has one total at most.
  const validateTotalQuestion = useCallback(
    (value: string, allValues: ChecklistQuestionForm) => {
      const missing = required(value);
      if (missing) return missing;
      const child = numberChildren.find(
        (candidate) => toHexUuid(candidate.uuid) === toHexUuid(value),
      );
      // A rule on a question that has left the group or is no longer a
      // number is dropped on save (see toColumnRulesBody), not refused.
      if (!child) return undefined;
      if (!canTotalColumn(child)) {
        return translate(
          'Set the minimum value of “{question}” to 0 or more first.',
          { question: child.description },
        );
      }
      const uses = (allValues.column_totals || []).filter(
        (rule) => toHexUuid(rule?.question) === toHexUuid(value),
      ).length;
      return uses > 1
        ? translate('“{question}” has more than one column total.', {
            question: child.description,
          })
        : undefined;
    },
    [numberChildren],
  );

  const isStaleTotal = (reference: unknown) =>
    Boolean(reference) &&
    !numberChildren.some(
      (child) => toHexUuid(child.uuid) === toHexUuid(reference),
    );

  if (!groupChildren.length) {
    return (
      <FormText as="div" variant="muted" className="mb-4">
        {translate(
          'Rules across rows, a column total or answers that differ from row to row, name the questions of the group: add questions to the group, then edit the group to set them.',
        )}
      </FormText>
    );
  }

  const totalsTaken = (values.column_totals || []).length;
  return (
    <>
      <FormFieldset className="mb-4">
        <FormLegend>{translate('Column totals')}</FormLegend>
        <FormText as="div" variant="muted" className="mb-2">
          {translate(
            'The most the rows may add up to in a number column. With "Exactly", the group counts as answered only when they add up to it; a draft may fall short.',
          )}
        </FormText>
        <FieldArray name="column_totals">
          {({ fields }) => (
            <>
              {fields.map((name, index) => (
                <div key={name} className="flex items-start gap-2.5">
                  <SelectGroup
                    name={`${name}.question`}
                    options={totalOptions}
                    simpleValue
                    validate={validateTotalQuestion}
                    label={translate('Question')}
                    className="grow"
                    required
                    disabled={lock.answers}
                    {...(isStaleTotal(fields.value?.[index]?.question)
                      ? {
                          description: translate(
                            'Its question has left the group or is no longer a number question: the total is dropped on save.',
                          ),
                        }
                      : {})}
                  />
                  <NumberGroup
                    name={`${name}.max`}
                    min={0}
                    validate={validateMaximum}
                    label={translate('Maximum total')}
                    required
                  />
                  <BooleanGroup
                    name={`${name}.exact`}
                    label={translate('Exactly')}
                    className="mt-8"
                  />
                  <BaseButton
                    tooltip={translate('Remove')}
                    onClick={() => fields.remove(index)}
                    iconNode={<TrashIcon weight="bold" />}
                    variant="text-danger"
                    className="mt-7"
                    size="lg"
                  />
                </div>
              ))}
              <BaseButton
                onClick={() => fields.push({ exact: false })}
                label={translate('Add column total')}
                iconNode={<PlusIcon weight="bold" />}
                variant="text-primary"
                disabled={totalsTaken >= numberChildren.length}
                disabledReason={
                  numberChildren.length
                    ? translate('Each number question has one total at most.')
                    : translate('The group has no number question.')
                }
                size="lg"
              />
            </>
          )}
        </FieldArray>
      </FormFieldset>
      <SelectGroup
        name="unique_columns"
        options={uniqueOptions}
        simpleValue
        isMulti
        isClearable
        disabled={lock.answers}
        label={translate('Different in every row')}
        help={translate(
          'Each row must give a different answer to these questions.',
        )}
        space={4}
      />
    </>
  );
};
