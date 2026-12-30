import { LinkIcon } from '@phosphor-icons/react';
import { ComponentType, FC, useContext } from 'react';
import { Field, useField } from 'react-final-form';
import {
  CountrySelectField,
  DateField,
  DateTimeField,
  EmailField,
  InternationalPhoneNumberField,
  internationalPhoneNumber,
  NumberField,
  required,
  SelectField,
  StringField,
  SwitchField,
  TextField,
  YearField,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { QuestionAdmin, QuestionTypeEnum } from 'waldur-js-client';
import { FormText } from 'waldur-ui';

import { composeValidators } from '../validators';

import { AnswerComponentsContext } from './answerComponents';
import { ChecklistFileUpload } from './ChecklistFileUpload';
import { ConfirmationField } from './ConfirmationField';
import { LikertField } from './LikertField';
import {
  CHECKLIST_MULTI_SELECT_PROPS,
  getCharacterLimitError,
  getCharacterLimitHint,
  getMaxSelections,
  getSelectionCountError,
  getSelectionCountHint,
  getTextLengthError,
  getTextLengthHint,
  getWholeNumberError,
  isDisplayOnlyQuestionType,
  isQuestionFileType,
  isQuestionLikertType,
  isQuestionSelectType,
  RANGE_QUESTION_TYPES,
  ratingScale,
  useQuestionNumberValidator,
} from './questionTypes';
import { RatingField } from './RatingField';
import { ReadOnlyRichText } from './ReadOnlyRichText';

/** A web address: the browser's URL input (its keyboard, its autofill),
 * marked with a link. */
const UrlField = (props) => (
  <StringField {...props} type="url" icon={<LinkIcon weight="bold" />} />
);

/** The field each question type is answered in. File questions have their
 * own upload (ChecklistFileUpload). Rich text is a plain text area here: a
 * form with the rich editor (RichTextAnswer) passes it in `components` or
 * AnswerComponentsContext. */
const QUESTION_COMPONENTS: Partial<Record<QuestionTypeEnum, ComponentType>> = {
  text_input: StringField,
  text_area: TextField,
  boolean: SwitchField,
  confirmation: ConfirmationField as ComponentType,
  number: NumberField,
  date: DateField,
  datetime: DateTimeField,
  single_select: SelectField,
  multi_select: SelectField,
  url: UrlField,
  email: EmailField,
  country: CountrySelectField,
  phone_number: InternationalPhoneNumberField,
  year: YearField,
  rating: RatingField as ComponentType,
  likert: LikertField as ComponentType,
  rich_text: TextField,
};

const TEXT_QUESTION_TYPES: string[] = [
  'text_input',
  'text_area',
  'url',
  'email',
  'number',
];

/** A text answer's length against its limits, under the field, kept up to
 * date while the respondent types. */
const CharacterCount: FC<{
  name: string;
  question: QuestionAdmin;
  hint: (question: QuestionAdmin, value: unknown) => string | undefined;
  /** Why the length is refused: once it shows under the field, it takes the
   * count's place, as it says the count itself. */
  error?: (question: QuestionAdmin, value: unknown) => string | undefined;
}> = ({ name, question, hint, error }) => {
  const { input, meta } = useField(name, {
    subscription: { value: true, touched: true },
  });
  if (meta.touched && error?.(question, input.value)) return null;
  return (
    <FormText
      as="div"
      variant="muted"
      className="mt-1"
      data-testid="question-character-count"
    >
      {hint(question, input.value)}
    </FormText>
  );
};

type OwnProps = {
  question: QuestionAdmin;
  name: string;
  /** Fields that replace the default for a question type: the portal's rich
   * text editor for `rich_text`. */
  components?: Partial<Record<QuestionTypeEnum, ComponentType<any>>>;
  /** A check of the caller's, run after the field's own: it adds to them,
   * it never replaces them. */
  validate?: (value: any, allValues?: any, meta?: any) => any;
  /** Whether an unanswered required question is an error here (it is by
   * default). A form that counts it as a part left to complete, and lets a
   * draft be saved without it, turns this off; the answer's own checks (its
   * range, its form) still run. */
  validateRequired?: boolean;
  /** Whether the question must be answered for the form's values as they
   * are when it is checked: for a question required only under a condition,
   * which `question.required` reads as it was at the last render. */
  isRequired?: (allValues: unknown) => boolean;
} & Record<string, any>;

/** One checklist question as a form field, by its type, with its required
 * and range checks. */
export const QuestionAnswerField = ({
  question,
  name,
  components,
  validate: extraValidate,
  validateRequired = true,
  isRequired,
  ...props
}: OwnProps) => {
  const type = question.question_type;
  const isSelectType = isQuestionSelectType(type);
  const numberValidator = useQuestionNumberValidator(question);
  const formComponents = useContext(AnswerComponentsContext);

  // An unticked confirmation is no answer, while a boolean's "No" is one.
  const requiredCheck =
    type === 'confirmation' ? (value) => required(value || null) : required;
  const checksRequired =
    validateRequired && (isRequired !== undefined || question.required);
  const requiredValidator = (value, allValues?) =>
    !isRequired || isRequired(allValues) ? requiredCheck(value) : undefined;
  const validators = [];
  if (checksRequired) validators.push(requiredValidator);
  if (RANGE_QUESTION_TYPES.includes(type)) validators.push(numberValidator);
  if (type === 'phone_number') validators.push(internationalPhoneNumber);
  const maxSelections = getMaxSelections(question);
  if (maxSelections !== null) {
    validators.push((value) => getSelectionCountError(question, value));
  }
  const hasCharacterLimit =
    getCharacterLimitHint(question, undefined) !== undefined;
  if (hasCharacterLimit) {
    validators.push((value) => getCharacterLimitError(question, value));
  }
  const hasTextLength = getTextLengthHint(question, undefined) !== undefined;
  if (hasTextLength) {
    validators.push((value) => getTextLengthError(question, value));
  }
  const integerOnly = type === 'number' && Boolean(question.integer_only);
  if (integerOnly) {
    validators.push((value) => getWholeNumberError(question, value));
  }
  if (extraValidate) validators.push(extraValidate);
  const validate =
    validators.length > 0 ? composeValidators(...validators) : undefined;

  // A title, instructions or section has no answer: the form around it shows
  // its text.
  if (isDisplayOnlyQuestionType(type)) {
    return null;
  }

  // File uploads are sent to the checklist's upload (or base64 encoded where
  // the form has none) and may hold several files, so they use a dedicated
  // component rather than the generic field map.
  if (isQuestionFileType(type)) {
    return (
      <Field
        name={name}
        validate={
          checksRequired
            ? composeValidators(
                requiredValidator,
                ...(extraValidate ? [extraValidate] : []),
              )
            : extraValidate
        }
        render={({ input, meta }) => (
          <ChecklistFileUpload
            input={input}
            question={question}
            onRejectionChange={props.onRejectionChange}
            savedValue={meta.initial}
          />
        )}
      />
    );
  }

  // How many options to choose, under the field, for the respondent.
  const countHint = props.disabled
    ? undefined
    : getSelectionCountHint(question);

  const field = (
    <Field
      name={name}
      placeholder={
        ['text_input', 'text_area'].includes(type)
          ? translate('Answer')
          : type === 'number'
            ? '0'
            : undefined
      }
      component={
        // Read-only rich text is never the editor, whatever the form gives:
        // in a repeating group's cells too.
        (type === 'rich_text' && props.disabled
          ? ReadOnlyRichText
          : components?.[type] ||
            formComponents[type] ||
            QUESTION_COMPONENTS[type] ||
            StringField) as any
      }
      {...(isSelectType
        ? {
            options: question.question_options,
            getOptionValue: (opt) => opt.uuid,
            simpleValue: true,
            isMulti: type === 'multi_select',
            isClearable: !question.required,
            ...(type === 'multi_select' ? CHECKLIST_MULTI_SELECT_PROPS : {}),
            // Once the most options are chosen, the others wait until one
            // is removed: the server refuses more.
            ...(maxSelections !== null
              ? {
                  isOptionDisabled: (option, selected) =>
                    selected.length >= maxSelections &&
                    !selected.some((chosen) => chosen.uuid === option.uuid),
                }
              : {}),
          }
        : {})}
      {...(isQuestionLikertType(type) ||
      // A rating's field draws the question's scale.
      (type === 'rating' &&
        (components?.[type] || formComponents[type]) === undefined)
        ? { question }
        : {})}
      {...(type === 'number' &&
      (ratingScale(question).step !== null || integerOnly)
        ? // The box's carets move by the question's step, counted from its
          // minimum as the backend counts it: the browser counts a step
          // from `min`, else from 0. Whole numbers go by 1.
          {
            step: ratingScale(question).step ?? 1,
            min: ratingScale(question).min ?? undefined,
            max: ratingScale(question).max ?? undefined,
          }
        : {})}
      {...(type === 'confirmation'
        ? { required: question.required, 'aria-label': question.description }
        : {})}
      {...(type === 'year'
        ? {
            minYear:
              question.min_value != null && question.min_value !== ''
                ? Number(question.min_value)
                : undefined,
            maxYear:
              question.max_value != null && question.max_value !== ''
                ? Number(question.max_value)
                : undefined,
          }
        : {})}
      validate={validate}
      format={(value) => {
        if (type === 'single_select' && value) return value[0];
        if (type === 'multi_select' && !value?.length) return [];
        // A text box with no answer shows an empty string, not undefined,
        // so it stays a controlled input when an answer is cleared or
        // arrives later (a row of a repeating group that moved up, say).
        if (value == null && TEXT_QUESTION_TYPES.includes(type)) return '';
        return value;
      }}
      // A number, year or rating is kept as a number: the year box hands
      // over its text, which saved as is would not equal a number elsewhere
      // (a visibility rule, a review trigger).
      parse={(value) =>
        [null, undefined, '', []].includes(value)
          ? null
          : RANGE_QUESTION_TYPES.includes(type)
            ? Number(value)
            : type === 'single_select'
              ? [value]
              : value
      }
      {...props}
    />
  );
  const characterCount =
    (hasCharacterLimit || hasTextLength) && !props.disabled ? (
      <CharacterCount
        name={name}
        question={question}
        hint={hasCharacterLimit ? getCharacterLimitHint : getTextLengthHint}
        error={hasCharacterLimit ? undefined : getTextLengthError}
      />
    ) : null;
  if (!countHint) {
    return characterCount ? (
      <>
        {field}
        {characterCount}
      </>
    ) : (
      field
    );
  }
  return (
    <>
      {field}
      {characterCount}
      <FormText
        as="div"
        variant="muted"
        className="mt-1"
        data-testid="question-count-hint"
      >
        {countHint}
      </FormText>
    </>
  );
};
