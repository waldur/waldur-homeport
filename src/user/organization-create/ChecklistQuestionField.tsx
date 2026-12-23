import { FC, useMemo } from 'react';
import { Field } from 'react-final-form';

import {
  InternationalPhoneNumberField,
  internationalPhoneNumber,
} from 'waldur-form';
import {
  CHECKLIST_MULTI_SELECT_PROPS,
  ConfirmationField,
  getVisibleQuestions,
  useQuestionNumberValidator,
} from 'waldur-projects';
import { GuidanceText } from 'waldur-ui';

import { markdownToPlainText } from '@/core/sanitize';
import { composeValidators, email, required } from '@/core/validators';
import {
  BooleanGroup,
  CountrySelectGroup,
  DateGroup,
  DateTimeGroup,
  EmailGroup,
  FileUploadGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
  TextGroup,
  YearGroup,
} from '@/form';
import { FormGroup } from '@/form/FormGroup';
import { translate } from '@/i18n';

import { QuestionWithMetadata } from './utils';

interface ChecklistQuestionFieldProps {
  question: QuestionWithMetadata;
  allQuestions?: QuestionWithMetadata[];
  formValues?: Record<string, any>;
}

export const ChecklistQuestionField: FC<ChecklistQuestionFieldProps> = ({
  question,
  allQuestions,
  formValues,
}) => {
  const fieldName = `question_${question.uuid}`;
  const type = question.question_type;
  const isRequired = question.required;

  const numberValidator = useQuestionNumberValidator(question);

  const isVisible = useMemo(() => {
    if (!allQuestions || !formValues) {
      return true;
    }

    const questions = allQuestions.some((q) => q.uuid === question.uuid)
      ? allQuestions
      : [...allQuestions, question];
    return getVisibleQuestions(
      questions,
      (q) => `question_${q.uuid}`,
      formValues,
    ).some((q) => q.uuid === question.uuid);
  }, [question, allQuestions, formValues]);

  if (!isVisible) {
    return null;
  }

  const validators = [];
  if (isRequired) validators.push(required);
  if (type === 'email') validators.push(email);
  if (type === 'phone_number') validators.push(internationalPhoneNumber);
  if (type === 'number' && numberValidator) validators.push(numberValidator);

  const commonProps = {
    name: fieldName,
    label: question.description,
    required: isRequired,
    validate:
      validators.length > 0 ? composeValidators(...validators) : undefined,
  };

  // Guidance is Markdown; a placeholder holds only its words, without the
  // syntax of a link or emphasis.
  const guidance = question.user_guidance
    ? markdownToPlainText(question.user_guidance)
    : undefined;
  const placeholder = guidance || translate('Type your answer here');

  switch (type) {
    case 'text_input':
      return (
        <StringGroup
          {...commonProps}
          key={question.uuid}
          placeholder={placeholder}
        />
      );

    case 'text_area':
      return (
        <TextGroup
          {...commonProps}
          key={question.uuid}
          placeholder={placeholder}
          rows={3}
        />
      );

    case 'single_select':
      return (
        <SelectGroup
          {...commonProps}
          key={question.uuid}
          simpleValue
          isClearable={!isRequired}
          options={(
            question.question_options as
              Array<{ label: string; uuid: string }> | undefined
          )?.map((opt) => ({
            label: opt.label,
            value: opt.uuid,
          }))}
        />
      );

    case 'multi_select':
      return (
        <SelectGroup
          {...commonProps}
          key={question.uuid}
          simpleValue
          isMulti
          {...CHECKLIST_MULTI_SELECT_PROPS}
          isClearable={!isRequired}
          options={(
            question.question_options as
              Array<{ label: string; uuid: string }> | undefined
          )?.map((opt) => ({
            label: opt.label,
            value: opt.uuid,
          }))}
        />
      );

    case 'number':
      return (
        <NumberGroup
          {...commonProps}
          key={question.uuid}
          placeholder="0"
          min={question.min_value}
          max={question.max_value}
        />
      );

    case 'date':
      return <DateGroup {...commonProps} key={question.uuid} />;

    case 'datetime':
      return <DateTimeGroup {...commonProps} key={question.uuid} />;

    case 'year':
      return (
        <YearGroup
          {...commonProps}
          key={question.uuid}
          placeholder={guidance}
        />
      );

    case 'boolean':
      return (
        <BooleanGroup
          {...commonProps}
          key={question.uuid}
          description={
            question.user_guidance ? (
              <GuidanceText text={question.user_guidance} />
            ) : undefined
          }
        />
      );

    case 'confirmation':
      return (
        <Field
          key={question.uuid}
          name={commonProps.name}
          validate={isRequired ? (value) => required(value || null) : undefined}
        >
          {({ input, meta }) => (
            <FormGroup
              meta={meta}
              description={
                question.user_guidance ? (
                  <GuidanceText text={question.user_guidance} />
                ) : undefined
              }
            >
              <ConfirmationField
                input={input}
                label={question.description}
                required={isRequired}
              />
            </FormGroup>
          )}
        </Field>
      );

    case 'email':
      return (
        <EmailGroup
          {...commonProps}
          key={question.uuid}
          placeholder={guidance}
        />
      );

    case 'phone_number':
      return (
        <Field {...commonProps} key={question.uuid}>
          {({ input, meta }) => (
            <FormGroup {...commonProps} meta={meta} controlId={input.name}>
              <InternationalPhoneNumberField
                input={input}
                meta={meta}
                placeholder={guidance}
              />
            </FormGroup>
          )}
        </Field>
      );

    case 'url':
      return (
        <StringGroup
          {...commonProps}
          key={question.uuid}
          placeholder={guidance}
          type="url"
        />
      );

    case 'file':
    case 'multiple_files':
      return (
        <FileUploadGroup
          {...commonProps}
          key={question.uuid}
          showFileName={true}
          buttonLabel={translate('Browse')}
        />
      );

    case 'rating':
      return (
        <NumberGroup
          {...commonProps}
          key={question.uuid}
          placeholder="0"
          min={question.min_value || 0}
          max={question.max_value || 10}
        />
      );

    case 'country':
      return (
        <CountrySelectGroup
          {...commonProps}
          key={question.uuid}
          placeholder={placeholder}
          isClearable={!isRequired}
        />
      );

    default:
      return (
        <StringGroup
          {...commonProps}
          key={question.uuid}
          placeholder={placeholder}
        />
      );
  }
};
