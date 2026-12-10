import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { ComponentType, useCallback } from 'react';
import { Field } from 'react-final-form';
import { FieldArray, FieldArrayRenderProps } from 'react-final-form-arrays';
import {
  ChecklistOperators,
  checklistsAdminQuestionsList,
  QuestionAdmin,
  QuestionTypeEnum,
} from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardToolbar,
} from 'waldur-ui';

import { getAllPages } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { AtLeast } from '@/core/types';
import { required } from '@/core/validators';
import {
  RadioGroup,
  SelectGroup,
  SelectField,
  CommaSeparatedListGroup,
  BooleanGroup,
  NumberGroup,
  DateGroup,
  DateTimeGroup,
  FileUploadGroup,
  YearGroup,
} from '@/form';
import { FormGroup } from '@/form';
import { translate } from '@/i18n';
import { VisibilityQuestion } from '@/marketplace-checklist/types';
import {
  isDisplayOnlyQuestionType,
  questionConditionOperatorOptions,
} from '@/marketplace-checklist/utils';
import { NoResult } from '@/navigation/header/search/NoResult';

interface FieldValue {
  depends_on_question?;
  operator?: ChecklistOperators;
  required_answer_value?;
}

const getConditionOptions = (questionType: QuestionTypeEnum) =>
  questionType
    ? questionConditionOperatorOptions.filter(
        (opt) =>
          opt.compatible === 'all' || opt.compatible.includes(questionType),
      )
    : questionConditionOperatorOptions;

const questionGroupComponent: Record<
  Exclude<QuestionTypeEnum, 'file'>,
  ComponentType<any>
> = {
  text_input: CommaSeparatedListGroup,
  text_area: CommaSeparatedListGroup,
  boolean: BooleanGroup,
  number: NumberGroup,
  date: DateGroup,
  datetime: DateTimeGroup,
  single_select: SelectGroup,
  multi_select: SelectGroup,
  multiple_files: FileUploadGroup,
  url: CommaSeparatedListGroup,
  email: CommaSeparatedListGroup,
  country: CommaSeparatedListGroup,
  phone_number: CommaSeparatedListGroup,
  year: YearGroup,
  rating: NumberGroup,
  likert: NumberGroup,
  // RICH_TEXT only takes not_empty, which has no value, but the type
  // requires an entry; CommaSeparatedListGroup is unreachable in practice.
  rich_text: CommaSeparatedListGroup,
  // Likewise no operator compares a repeating group's rows.
  repeating_group: CommaSeparatedListGroup,
  // Titles, instructions and sections are never depended on.
  title: CommaSeparatedListGroup,
  instructions: CommaSeparatedListGroup,
  section: CommaSeparatedListGroup,
};

export const FieldsListGroup = ({
  fields,
  questions,
}: FieldArrayRenderProps<FieldValue, HTMLElement> & {
  questions: VisibilityQuestion[];
}) => {
  const addDisabled =
    fields.value?.some(
      (v) =>
        !v.depends_on_question ||
        !v.operator ||
        (v.operator !== 'not_empty' &&
          !v.required_answer_value &&
          ![false, 0].includes(v.required_answer_value)),
    ) || fields?.length >= questions?.length;

  const addRow = () => {
    if (!addDisabled) fields.push({});
  };

  const removeRow = (index: number) => fields.remove(index);

  const getOptions = useCallback(
    (index) =>
      questions
        ? questions.filter(
            (q) =>
              q &&
              !fields.value?.some?.(
                (value, i) =>
                  i !== index && value.depends_on_question === q.url,
              ),
          )
        : [],
    [questions, fields],
  );

  return (
    <>
      <div className="mb-4">
        <RadioGroup
          name="dependency_logic_operator"
          defaultValue="and"
          label={translate(
            'When multiple conditions exist, show this question if:',
          )}
          choices={[
            {
              label: translate('All conditions match (AND)'),
              value: 'and',
            },
            {
              label: translate('Any condition matches (OR)'),
              value: 'or',
            },
          ]}
          orientation="horizontal"
          disabled={fields.length < 2}
          tooltip={
            fields.length < 2
              ? translate('Add more conditions to configure logic combination')
              : undefined
          }
        />
      </div>
      {fields.map((name, i) => {
        const selectedQuestion = questions.find(
          (q) => q.url === fields.value[i]?.depends_on_question,
        );

        const isSelectType = ['single_select', 'multi_select'].includes(
          selectedQuestion?.question_type,
        );

        return (
          <Card bordered key={name} className="bg-secondary mb-2.5">
            <CardHeader className="mx-3 min-h-auto">
              <h6 className="mb-0 text-tertiary">
                {translate('Condition {index}', { index: i + 1 })}
              </h6>
              <CardToolbar className="m-0">
                <BaseButton
                  tooltip={translate('Remove')}
                  onClick={() => removeRow(i)}
                  iconNode={<TrashIcon weight="bold" />}
                  variant="text-danger"
                  size="lg"
                />
              </CardToolbar>
            </CardHeader>
            <CardContent key={name + i} className="px-3">
              <FormGroup
                label={translate('Depends on question')}
                description={translate(
                  'Only show this question based on previous answers',
                )}
                id={`${name}.depends_on_question`}
              >
                <Field
                  name={`${name}.depends_on_question`}
                  validate={required}
                  render={({ input }) => (
                    <SelectField
                      id={`${name}.depends_on_question`}
                      input={{
                        ...input,
                        onChange: (value) => {
                          if (fields.value[i]?.depends_on_question !== value) {
                            const question = questions.find(
                              (q) => q.url === value,
                            );
                            fields.update(i, {
                              depends_on_question: value,
                              operator: undefined,
                              required_answer_value:
                                question.question_type === 'boolean'
                                  ? false
                                  : question.question_type === 'multi_select'
                                    ? []
                                    : undefined,
                            });
                          } else {
                            input.onChange(value);
                          }
                        },
                      }}
                      options={getOptions(i)}
                      getOptionValue={(option) => option.url}
                      getOptionLabel={(option) => option.description}
                      simpleValue
                    />
                  )}
                />
              </FormGroup>
              <SelectGroup
                name={`${name}.operator`}
                options={getConditionOptions(selectedQuestion?.question_type)}
                simpleValue
                validate={required}
                isDisabled={!fields.value[i]?.depends_on_question}
                label={translate('Condition')}
              />
              {(() => {
                if (fields.value[i]?.operator === 'not_empty') return null;
                const DynamicGroupComponent =
                  questionGroupComponent[selectedQuestion?.question_type] ||
                  CommaSeparatedListGroup;

                return (
                  <DynamicGroupComponent
                    label={translate('Value')}
                    description={
                      ['text_area', 'text_input'].includes(
                        selectedQuestion?.question_type,
                      )
                        ? translate(
                            'Comma separated values that trigger this question',
                          )
                        : translate('Values that trigger this question')
                    }
                    spaceless
                    name={`${name}.required_answer_value`}
                    validate={required}
                    disabled={!fields.value[i]?.operator}
                    format={(value) =>
                      value &&
                      selectedQuestion?.question_type === 'single_select'
                        ? value[0]
                        : value
                    }
                    parse={(value) =>
                      selectedQuestion?.question_type === 'number'
                        ? Number(value)
                        : selectedQuestion?.question_type === 'single_select'
                          ? [value]
                          : value
                    }
                    {...(isSelectType
                      ? {
                          isDisabled: !fields.value[i]?.operator,
                          options: selectedQuestion?.question_options,
                          getOptionValue: (opt) => opt.uuid,
                          simpleValue: true,
                          isMulti:
                            selectedQuestion?.question_type === 'multi_select',
                        }
                      : {})}
                  />
                );
              })()}
            </CardContent>
          </Card>
        );
      })}
      <div>
        <BaseButton
          onClick={addRow}
          label={translate('Add condition')}
          iconNode={<PlusIcon weight="bold" />}
          variant="text-primary"
          disabled={addDisabled}
          disabledReason={translate(
            'Complete all condition fields before adding another',
          )}
          size="sm"
        />
      </div>
    </>
  );
};

export const QuestionVisibilityForm = ({
  checklistUuid,
  question,
  questions,
}: {
  checklistUuid?: string;
  question?: AtLeast<QuestionAdmin, 'uuid'>;
  // Unsaved siblings, given in place of fetching the checklist's questions.
  questions?: VisibilityQuestion[];
}) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ChecklistQuestions', checklistUuid],
    queryFn: () =>
      // Every page: a group or condition may sit past the first one.
      getAllPages((page) =>
        checklistsAdminQuestionsList({
          query: { checklist_uuid: checklistUuid, page },
        }),
      ),
    staleTime: UI_STALE_TIME,
    enabled: !questions,
  });

  if (questions) {
    return questions.length ? (
      <FieldArray
        name="conditions"
        component={FieldsListGroup}
        questions={questions}
      />
    ) : (
      <NoResult
        title={translate('There are no other questions yet')}
        message={translate(
          'Add more questions before setting visibility conditions.',
        )}
        noAction
      />
    );
  }

  if (isLoading) {
    return <LoadingSpinner />;
  } else if (error) {
    return <LoadingErred loadData={refetch} />;
  }

  if (!data.length) {
    return (
      <NoResult
        title={translate('There are no questions in this checklist yet')}
        message={translate(
          'Please add questions to the checklist before setting visibility conditions.',
        )}
        callback={refetch}
        buttonTitle={translate('Refresh')}
      />
    );
  }

  return (
    <FieldArray
      name="conditions"
      component={FieldsListGroup}
      // A question inside a repeating group is answered per row, and a
      // title, instructions or section takes no answer: nothing can depend
      // on them. Nor can a section depend on a question inside it.
      questions={data.filter(
        (q) =>
          q.uuid !== question?.uuid &&
          !q.parent &&
          !isDisplayOnlyQuestionType(q.question_type) &&
          !(question?.uuid && q.section === question.uuid),
      )}
    />
  );
};
