import { FC } from 'react';
import { Field, useForm } from 'react-final-form';
import {
  CommaSeparatedListGroup,
  FormGroup,
  required,
  requiredArray,
  SelectField,
  SelectGroup,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Card, CardContent } from 'waldur-ui';

import { getConditionCandidates } from './conditionCandidates';
import { useChecklistQuestions } from './QuestionGroupFields';
import {
  getConditionOptions,
  isSelectQuestionType,
  questionGroupComponent,
  unavailableConditionMessage,
} from './QuestionVisibilityForm';
import { ChecklistQuestionForm } from './types';

/**
 * The answer that makes a question required, as a visibility condition is
 * set: a question of the same form, an operator and a value. The questions
 * offered are those a condition may name where the question sits.
 */
export const QuestionRequiredWhenFields: FC<{
  values: ChecklistQuestionForm;
  checklistUuid?: string;
  questionUuid?: string;
  disabled?: boolean;
}> = ({ values, checklistUuid, questionUuid, disabled }) => {
  const form = useForm();
  const loaded = useChecklistQuestions(checklistUuid);
  const questions = getConditionCandidates(loaded || [], {
    uuid: questionUuid,
    parent: values.parent,
  });
  const selected = questions.find(
    (q) => q.uuid === values.required_when_question,
  );
  // Kept from before the question moved into or out of a group: the server
  // refuses the save while the condition names it.
  const isUnavailable = (value: unknown) =>
    Boolean(loaded) &&
    Boolean(value) &&
    !questions.some((q) => q.uuid === value);
  const type = selected?.question_type;
  const isSelectType = isSelectQuestionType(type);
  const ValueGroup = questionGroupComponent[type] || CommaSeparatedListGroup;
  const hasValue =
    Boolean(values.required_when_operator) &&
    values.required_when_operator !== 'not_empty' &&
    type !== 'confirmation';

  return (
    <Card bordered className="bg-secondary mb-4">
      <CardContent className="px-3 pt-4">
        <FormGroup
          label={translate('Depends on question')}
          id="required_when_question"
          required
        >
          {isUnavailable(values.required_when_question) && (
            <p className="mb-2 text-sm text-danger" role="alert">
              {unavailableConditionMessage()}
            </p>
          )}
          <Field
            name="required_when_question"
            validate={(value) =>
              required(value) ||
              (isUnavailable(value) ? unavailableConditionMessage() : undefined)
            }
            render={({ input }) => (
              <SelectField
                id="required_when_question"
                input={{
                  ...input,
                  onChange: (value) => {
                    if (value === input.value) return;
                    const question = questions.find((q) => q.uuid === value);
                    input.onChange(value);
                    form.batch(() => {
                      form.change(
                        'required_when_operator',
                        question?.question_type === 'confirmation'
                          ? 'equals'
                          : '',
                      );
                      form.change(
                        'required_when_value',
                        question?.question_type === 'confirmation'
                          ? true
                          : question?.question_type === 'boolean'
                            ? false
                            : isSelectQuestionType(question?.question_type)
                              ? []
                              : undefined,
                      );
                    });
                  },
                }}
                options={questions}
                getOptionValue={(option) => option.uuid}
                getOptionLabel={(option) => option.description}
                simpleValue
                isDisabled={disabled}
              />
            )}
          />
        </FormGroup>
        <SelectGroup
          name="required_when_operator"
          options={getConditionOptions(type)}
          simpleValue
          validate={required}
          isDisabled={disabled || !values.required_when_question}
          label={translate('Condition')}
          required
        />
        {hasValue && (
          <ValueGroup
            label={translate('Value')}
            description={
              ['text_area', 'text_input'].includes(type)
                ? translate(
                    'Comma separated values that make this question required',
                  )
                : translate('Values that make this question required')
            }
            spaceless
            name="required_when_value"
            validate={isSelectType ? requiredArray : required}
            disabled={disabled}
            parse={(value) => (type === 'number' ? Number(value) : value)}
            {...(isSelectType
              ? {
                  isDisabled: disabled,
                  options: selected?.question_options,
                  getOptionValue: (opt) => opt.uuid,
                  simpleValue: true,
                  isMulti: true,
                }
              : {})}
          />
        )}
      </CardContent>
    </Card>
  );
};
