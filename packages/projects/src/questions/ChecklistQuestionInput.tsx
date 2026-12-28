import { isEqual } from 'es-toolkit';
import { FC, useContext, useMemo } from 'react';
import { Field, FieldMetaState } from 'react-final-form';
import {
  FieldError,
  FieldWarning,
  FormGroup,
  isLegacyPhoneNumber,
  legacyPhoneNumberHint,
  SelectField,
  submittablePhoneNumber,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { FormText, GuidanceText } from 'waldur-ui';

import {
  AnswerComponentsContext,
  AnswerErrorIdContext,
} from './answerComponents';
import { ChecklistFileUpload } from './ChecklistFileUpload';
import { QuestionAnswerField } from './QuestionAnswerField';
import { DependencyCheck, isRequiredNow } from './questionDependencies';
import { QuestionDependencyHint } from './QuestionDependencyHint';
import {
  answerErrorId,
  getQuestionRangeHint,
  isQuestionFileType,
  RANGE_QUESTION_TYPES,
  useQuestionNumberValidator,
} from './questionTypes';
import { RepeatingGroupField } from './RepeatingGroupField';
import { RichTextAnswer } from './RichTextAnswer';
import { isSumQuestion, SumAnswerField } from './SumAnswerField';

/** A checklist question on a proposal form: its type, label, options and
 * limits, as the API returns them. */
export interface ChecklistQuestion {
  uuid: string;
  description: string;
  question_type: string;
  required?: boolean;
  user_guidance?: string | null;
  dependencies_info?: unknown;
  /** The answer an earlier step gave, which this one starts from. */
  prefill?: { answer_data: unknown; step_name: string } | null;
  [key: string]: any;
}

// A boolean question is a Yes/No select that can be left unanswered: a
// switch would read an unanswered required question as "No", and a "No" a
// question needs could not be told from no answer.
const BOOLEAN_OPTIONS = [
  { value: true, label: translate('Yes') },
  { value: false, label: translate('No') },
];
const BOOLEAN_AS_SELECT = { boolean: SelectField };
const BOOLEAN_PROPS = {
  options: BOOLEAN_OPTIONS,
  simpleValue: true,
  isClearable: true,
};

const isBlank = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** No answer is no answer however it is held; a select's answer is a list
 * compared by value, so picking the saved option again changes nothing. */
const sameAnswer = (a: unknown, b: unknown) =>
  (isBlank(a) && isBlank(b)) || isEqual(a, b);

/**
 * Why the answer is refused, under its field: by the field's own check once
 * the respondent has left it (at once for an answer loaded that way), or by
 * the server on the last save until the answer is edited.
 *
 * It carries the field's check too. A field only hears of the state after
 * its own first render, and this one renders before the input's check has
 * run: without its own, an answer loaded out of range would show no error
 * until it was edited.
 */
/** The error AnswerError shows under the field, if any: the field's own
 * check once the respondent has left it (at once for an answer loaded that
 * way), or the server's on the last save until the answer is edited. */
const shownAnswerError = (
  meta: FieldMetaState<unknown>,
  showValidation: boolean,
): string | undefined =>
  showValidation &&
  typeof meta.error === 'string' &&
  (meta.touched || !meta.active)
    ? meta.error
    : !meta.dirtySinceLastSubmit
      ? meta.submitError
      : undefined;

const AnswerError: FC<{
  name: string;
  validate?: (value: unknown) => string | undefined;
  showValidation: boolean;
  /** A phone number held to E.164 form for submitting, see below. */
  strictPhoneNumber?: boolean;
}> = ({ name, validate, showValidation, strictPhoneNumber }) => (
  <Field
    name={name}
    validate={validate}
    // Whichever Field registers a name first decides how its value is
    // compared; this one keeps the input's rule should it come first.
    isEqual={sameAnswer}
    subscription={{
      error: true,
      active: true,
      touched: true,
      submitError: true,
      dirtySinceLastSubmit: true,
      ...(strictPhoneNumber ? { value: true, initial: true } : {}),
    }}
    render={({ input, meta }) => {
      // A number saved before phone numbers were checked is a hint, not an
      // error, until it is changed: it is kept as it is, only not submitted.
      if (
        strictPhoneNumber &&
        showValidation &&
        isLegacyPhoneNumber(input.value, meta.initial)
      ) {
        return <FieldWarning error={legacyPhoneNumberHint()} />;
      }
      const error = shownAnswerError(meta, showValidation);
      if (!error) return null;
      return (
        <>
          <FieldError error={error} id={answerErrorId(name)} />
          {strictPhoneNumber &&
            !isBlank(input.value) &&
            error === meta.error && (
              <FormText as="div" variant="muted" data-testid="phone-not-saved">
                {translate("Not saved until it's a valid number.")}
              </FormText>
            )}
        </>
      );
    }}
  />
);

/** The range a number takes, under its field, until an error under the
 * field takes its place (see AnswerError). */
const RangeHint: FC<{
  name: string;
  hint: string;
  showValidation: boolean;
}> = ({ name, hint, showValidation }) => (
  <Field
    name={name}
    isEqual={sameAnswer}
    subscription={{
      error: true,
      active: true,
      touched: true,
      submitError: true,
      dirtySinceLastSubmit: true,
    }}
    render={({ meta }) =>
      shownAnswerError(meta, showValidation) ? null : (
        <FormText as="div" variant="muted" data-testid="question-range">
          {hint}
        </FormText>
      )
    }
  />
);

/** Where the answer came from, until it is changed or saved. */
const PrefilledNote: FC<{
  name: string;
  prefill: ChecklistQuestion['prefill'];
}> = ({ name, prefill }) => (
  <Field
    name={name}
    isEqual={sameAnswer}
    subscription={{ value: true }}
    render={({ input }) =>
      isEqual(input.value, prefill.answer_data) ? (
        <FormText as="div" variant="muted" data-testid="question-prefilled">
          {translate(
            'Filled in from the answer given at “{step}”. You can change it; it is saved with the form.',
            { step: prefill.step_name },
          )}
        </FormText>
      ) : null
    }
  />
);

/**
 * One checklist question as a field of a proposal form, named
 * `compliance_<uuid>`: every question type in its own input (through the
 * shared question field), a number checked against its range, and the
 * question's dependency hint and guidance around it.
 *
 * Answers are held as the API keeps them, a single select's too (`[uuid]`).
 * An unanswered required question is not an error here: the form counts it
 * as a section left to complete, and a draft may be saved without it.
 */
export const ChecklistQuestionInput: FC<{
  question: ChecklistQuestion;
  name: string;
  disabled?: boolean;
  /**
   * The form saves drafts and submits (the proposal form): a phone number
   * must be in E.164 form to submit, one saved before numbers were checked
   * included, which is flagged with a hint; one changed to an invalid
   * number is left out of a draft, as its field says. Elsewhere such an
   * answer may be kept as it is.
   */
  strictPhoneNumbers?: boolean;
  /**
   * Whether the form's answers show a question of a repeating group: the
   * check the form shows its own questions by (see getDependencyCheck).
   */
  meetsDependencies?: DependencyCheck;
}> = ({
  question: stored,
  name,
  disabled = false,
  strictPhoneNumbers = false,
  meetsDependencies,
}) => {
  // Required always, or for the form's current answers (see isRequiredNow).
  const required = isRequiredNow(stored, meetsDependencies);
  const question = useMemo(
    () =>
      required === Boolean(stored.required) ? stored : { ...stored, required },
    [stored, required],
  );
  const type = question.question_type;
  const strictPhoneNumber = strictPhoneNumbers && type === 'phone_number';
  const numberValidator = useQuestionNumberValidator(question);
  const isRange = RANGE_QUESTION_TYPES.includes(type as any);
  const rangeHint = getQuestionRangeHint(question);
  // Rich text in the editor applicants get, in a repeating group's cells
  // too; a form may still choose its own fields.
  const formComponents = useContext(AnswerComponentsContext);
  const answerComponents = useMemo(
    () => ({ rich_text: RichTextAnswer, ...formComponents }),
    [formComponents],
  );

  return (
    <AnswerComponentsContext.Provider value={answerComponents}>
      <FormGroup
        // A confirmation's statement stands beside its box, as its label.
        label={type === 'confirmation' ? undefined : question.description}
        required={question.required}
      >
        {Boolean(question.dependencies_info) && (
          <QuestionDependencyHint
            dependencyInfo={question.dependencies_info as any}
          />
        )}
        {isSumQuestion(question) ? (
          <SumAnswerField question={question} name={name} />
        ) : type === 'repeating_group' ? (
          <RepeatingGroupField
            question={question}
            name={name}
            disabled={disabled}
            strictPhoneNumbers={strictPhoneNumbers}
            meetsDependencies={meetsDependencies}
          />
        ) : isQuestionFileType(type) ? (
          <Field
            name={name}
            render={({ input, meta }) => (
              <ChecklistFileUpload
                input={input}
                question={question}
                savedValue={meta.initial}
              />
            )}
          />
        ) : (
          <AnswerErrorIdContext.Provider value={answerErrorId(name)}>
            <QuestionAnswerField
              question={question as any}
              name={name}
              // Read-only rich text shows formatted: QuestionAnswerField sees
              // to it, in a repeating group's cells too.
              components={BOOLEAN_AS_SELECT}
              // The field checks the answer's range and form itself; required
              // is left to the form (see above).
              validateRequired={false}
              validate={strictPhoneNumber ? submittablePhoneNumber : undefined}
              isEqual={sameAnswer}
              disabled={disabled}
              {...(type === 'boolean' ? BOOLEAN_PROPS : {})}
              {...(type === 'country' ? { isDisabled: disabled } : {})}
              {...(type === 'confirmation'
                ? { label: question.description }
                : {})}
            />
          </AnswerErrorIdContext.Provider>
        )}
        {!isSumQuestion(question) && (
          <AnswerError
            name={name}
            validate={isRange ? numberValidator : undefined}
            // A read-only answer is not the viewer's to correct.
            showValidation={!disabled && type !== 'repeating_group'}
            strictPhoneNumber={strictPhoneNumber}
          />
        )}
        {question.prefill && !disabled && (
          <PrefilledNote name={name} prefill={question.prefill} />
        )}
        {rangeHint && !isSumQuestion(question) && (
          <RangeHint name={name} hint={rangeHint} showValidation={!disabled} />
        )}
        {question.user_guidance && (
          <FormText as="div" variant="muted">
            <GuidanceText text={question.user_guidance} />
          </FormText>
        )}
      </FormGroup>
    </AnswerComponentsContext.Provider>
  );
};
