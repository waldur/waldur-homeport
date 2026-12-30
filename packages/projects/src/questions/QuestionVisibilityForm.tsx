import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { ComponentType, useCallback, useMemo } from 'react';
import { Field, useFormState } from 'react-final-form';
import { FieldArray, FieldArrayRenderProps } from 'react-final-form-arrays';
import { getAllPages } from 'waldur-api-client';
import {
  required,
  requiredArray,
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
  FormGroup,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  ChecklistOperators,
  ChecklistTypeEnum,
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
  LoadingErred,
  NoResult,
} from 'waldur-ui';

import { useAnsweredLock } from './answeredLock';
import { getConditionCandidates } from './conditionCandidates';
import { UI_STALE_TIME } from './constants';
import { questionOfForm, useEarlierQuestions } from './earlierForms';
import { EditorLoading } from './EditorLoading';
import {
  answersHiddenFromApplicant,
  canHideFromApplicant,
  getConditionOperatorOptions,
} from './questionTypes';
import { AtLeast, ChecklistQuestionForm, VisibilityQuestion } from './types';

interface FieldValue {
  depends_on_question?;
  operator?: ChecklistOperators;
  required_answer_value?;
  depends_on_question_name?: string;
}

// The value of a condition on a select question is a list of option UUIDs:
// the options to match. A single-select question takes one option as its
// answer, but a condition on it ("is one of", "is not one of") may name
// several.
export const isSelectQuestionType = (questionType: QuestionTypeEnum) =>
  questionType === 'single_select' || questionType === 'multi_select';

// A confirmation is only ever asked whether it is ticked.
export const getConditionOptions = (questionType: QuestionTypeEnum) =>
  questionType === 'confirmation'
    ? [{ label: translate('Is ticked'), value: 'equals' }]
    : getConditionOperatorOptions().filter(
        (opt) =>
          !questionType ||
          opt.compatible === 'all' ||
          opt.compatible.includes(questionType),
      );

export const questionGroupComponent: Record<
  Exclude<QuestionTypeEnum, 'file'>,
  ComponentType<any>
> = {
  text_input: CommaSeparatedListGroup,
  text_area: CommaSeparatedListGroup,
  boolean: BooleanGroup,
  // Its condition's value is always true, so no field shows for it.
  confirmation: BooleanGroup,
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

export const unavailableConditionMessage = () =>
  translate(
    'This condition names a question that this question cannot depend on where it is now. Remove the condition to save.',
  );

export const FieldsListGroup = ({
  fields,
  questions,
  formUrls,
}: FieldArrayRenderProps<FieldValue, HTMLElement> & {
  questions: VisibilityQuestion[];
  // Every question of the form edited: a condition naming none of them is
  // on another form. Left out where all the questions are in `questions`.
  formUrls?: Set<string>;
}) => {
  // On a form people have answered, the conditions of an answered or
  // required question stay as they are (see AnsweredLock).
  const locked = useAnsweredLock().conditions;
  const addDisabled =
    fields.value?.some(
      (v) =>
        !v.depends_on_question ||
        !v.operator ||
        (v.operator !== 'not_empty' &&
          ((!v.required_answer_value &&
            ![false, 0].includes(v.required_answer_value)) ||
            (Array.isArray(v.required_answer_value) &&
              !v.required_answer_value.length))),
    ) ||
    // Each question is named once; a condition on a form not listed here
    // names none of them.
    questions?.every((q) =>
      fields.value?.some((v) => v.depends_on_question === q.url),
    );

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
    <fieldset disabled={locked} className="contents">
      {locked && (
        <p className="mb-4 text-sm text-tertiary">
          {translate(
            'People have answered this form, so the conditions of this question cannot change.',
          )}
        </p>
      )}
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

        const isSelectType = isSelectQuestionType(
          selectedQuestion?.question_type,
        );
        // Kept from before the question moved into or out of a group: the
        // server refuses the move while the condition names it.
        const unlisted =
          Boolean(fields.value[i]?.depends_on_question) && !selectedQuestion;
        // On a form this page does not list, such as any earlier step's
        // where the call is not known: kept as it is, or removed.
        const elsewhere =
          unlisted &&
          Boolean(formUrls) &&
          !formUrls.has(fields.value[i].depends_on_question);
        const unavailable = unlisted && !elsewhere;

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
            {elsewhere ? (
              <CardContent className="px-3 pb-4 text-sm">
                {translate(
                  'Depends on “{question}”, a question of another form. It can be removed here, but not changed.',
                  {
                    question: fields.value[i].depends_on_question_name ?? '',
                  },
                )}
              </CardContent>
            ) : (
              <CardContent key={name + i} className="px-3">
                <FormGroup
                  label={translate('Depends on question')}
                  description={translate(
                    'Only show this question based on previous answers',
                  )}
                  id={`${name}.depends_on_question`}
                >
                  {unavailable && (
                    <p className="mb-2 text-sm text-danger" role="alert">
                      {unavailableConditionMessage()}
                    </p>
                  )}
                  <Field
                    name={`${name}.depends_on_question`}
                    validate={(value) =>
                      required(value) ||
                      (questions.some((q) => q.url === value)
                        ? undefined
                        : unavailableConditionMessage())
                    }
                    render={({ input }) => (
                      <SelectField
                        id={`${name}.depends_on_question`}
                        input={{
                          ...input,
                          onChange: (value) => {
                            if (
                              fields.value[i]?.depends_on_question !== value
                            ) {
                              const question = questions.find(
                                (q) => q.url === value,
                              );
                              fields.update(i, {
                                depends_on_question: value,
                                operator:
                                  question.question_type === 'confirmation'
                                    ? 'equals'
                                    : undefined,
                                required_answer_value:
                                  question.question_type === 'confirmation'
                                    ? true
                                    : question.question_type === 'boolean'
                                      ? false
                                      : isSelectQuestionType(
                                            question.question_type,
                                          )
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
                        isDisabled={locked}
                      />
                    )}
                  />
                </FormGroup>
                <SelectGroup
                  name={`${name}.operator`}
                  options={getConditionOptions(selectedQuestion?.question_type)}
                  simpleValue
                  validate={required}
                  isDisabled={locked || !fields.value[i]?.depends_on_question}
                  label={translate('Condition')}
                />
                {(() => {
                  if (
                    fields.value[i]?.operator === 'not_empty' ||
                    selectedQuestion?.question_type === 'confirmation'
                  ) {
                    return null;
                  }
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
                      validate={isSelectType ? requiredArray : required}
                      disabled={locked || !fields.value[i]?.operator}
                      parse={(value) =>
                        selectedQuestion?.question_type === 'number'
                          ? Number(value)
                          : value
                      }
                      {...(isSelectType
                        ? {
                            isDisabled: locked || !fields.value[i]?.operator,
                            options: selectedQuestion?.question_options,
                            getOptionValue: (opt) => opt.uuid,
                            simpleValue: true,
                            isMulti: true,
                          }
                        : {})}
                    />
                  );
                })()}
              </CardContent>
            )}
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
    </fieldset>
  );
};

export const QuestionVisibilityForm = ({
  checklistUuid,
  checklistType,
  question,
  parent,
  questions,
}: {
  checklistUuid?: string;
  checklistType?: ChecklistTypeEnum | null;
  question?: AtLeast<QuestionAdmin, 'uuid'>;
  // The repeating group the question is in, as the form has it now.
  parent?: string | null;
  // Unsaved siblings, given in place of fetching the checklist's questions.
  questions?: VisibilityQuestion[];
}) => {
  const { values } = useFormState<ChecklistQuestionForm>({
    subscription: { values: true },
  });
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
  const earlier = useEarlierQuestions('conditions', !questions);
  const formUrls = useMemo(() => new Set(data?.map((q) => q.url)), [data]);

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

  if (isLoading || earlier.isLoading) {
    return <EditorLoading />;
  } else if (error || earlier.isError) {
    return (
      <LoadingErred
        loadData={() => Promise.all([refetch(), earlier.refetch()])}
      />
    );
  }

  if (!data.length && !earlier.data.length) {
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

  const dependentShown = !answersHiddenFromApplicant(
    {
      hidden_from_applicant:
        canHideFromApplicant({
          checklistType,
          questionType: values.question_type,
          parent: values.parent,
        }) && values.hidden_from_applicant,
      section: values.question_type === 'section' ? null : values.section,
      parent: values.parent,
    },
    data,
  );
  const chosen = new Set(
    (values.conditions || []).map((c) => c.depends_on_question),
  );

  // A question the applicant sees cannot depend on one whose answers are kept
  // from them: whether it shows would give them away. A condition already set
  // stays listed, for it to be removed.
  const offered = (q: QuestionAdmin, form: QuestionAdmin[]) =>
    !dependentShown ||
    !answersHiddenFromApplicant(q, form) ||
    chosen.has(q.url);

  return (
    <FieldArray
      name="conditions"
      component={FieldsListGroup}
      formUrls={formUrls}
      questions={[
        ...getConditionCandidates(data, {
          uuid: question?.uuid,
          parent,
        }).filter((q) => offered(q, data)),
        ...earlier.data.flatMap(({ form, questions: asked }) =>
          // A question of a group is answered once per row: none to read.
          getConditionCandidates(asked, undefined)
            .filter((q) => offered(q, asked))
            .map((q) => ({
              ...q,
              description: questionOfForm(q.description, form.name),
            })),
        ),
      ]}
    />
  );
};
