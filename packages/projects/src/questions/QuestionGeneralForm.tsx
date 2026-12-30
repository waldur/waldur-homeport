import { useEffect, useState } from 'react';
import { useForm, useFormState } from 'react-final-form';
import {
  required,
  StringGroup,
  TextGroup,
  SelectGroup,
  BooleanGroup,
  NumberGroup,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Checklist } from 'waldur-js-client';
import { ButtonCaret } from 'waldur-ui';

import { AnsweredFields } from './AnsweredFields';
import { useAnsweredLock } from './answeredLock';
import { LikertPreview } from './LikertField';
import { isPdfOnly } from './pdfOnly';
import { QuestionAnswerOptions } from './QuestionAnswerOptions';
import { QuestionFileFields } from './QuestionFileFields';
import {
  QuestionGroupFields,
  useChecklistQuestions,
} from './QuestionGroupFields';
import { QuestionLikertFields } from './QuestionLikertFields';
import { QuestionPrefillField } from './QuestionPrefillField';
import { QuestionRequiredWhenFields } from './QuestionRequiredWhenFields';
import { QuestionRichTextFields } from './QuestionRichTextFields';
import {
  QuestionSelectionFields,
  YesNoOptionsWarning,
} from './QuestionSelectionFields';
import { QuestionSumFields } from './QuestionSumFields';
import {
  AUTOFILL_QUESTION_TYPES,
  canHideFromApplicant,
  getAutofillSourceOptions,
  isCallFormChecklistType,
  isDisplayOnlyQuestionType,
  isQuestionFileType,
  PREFILL_QUESTION_TYPES,
  getQuestionTypeOptions,
  RANGE_QUESTION_TYPES,
  REPEATING_GROUP_CHILD_TYPES,
  TEXT_LENGTH_QUESTION_TYPES,
} from './questionTypes';
import { AtLeast, ChecklistQuestionForm } from './types';

// The server refuses a question of only spaces as blank.
const requiredText = (value) =>
  required(typeof value === 'string' ? value.trim() : value);

const isBlank = (value) =>
  value === null || value === undefined || value === '';

// Either bound may be left out; equal bounds are allowed, as on the server.
const notBelowMin = (value, allValues) =>
  !isBlank(value) &&
  !isBlank(allValues.min_value) &&
  Number(value) < Number(allValues.min_value)
    ? translate('Maximum value cannot be less than the minimum value.')
    : undefined;

// The server keeps a length as a whole number of at least 1.
const wholeAtLeastOne = (value) =>
  !isBlank(value) && !(Number.isInteger(Number(value)) && Number(value) >= 1)
    ? translate('Enter a whole number of at least 1.')
    : undefined;

const notBelowMinLength = (value, allValues) =>
  wholeAtLeastOne(value) ||
  (!isBlank(value) &&
  !isBlank(allValues.min_length) &&
  Number(value) < Number(allValues.min_length)
    ? translate('Maximum length cannot be less than the minimum length.')
    : undefined);

// As the server takes an export alias: a slug.
const slug = (value) =>
  value && !/^[-a-zA-Z0-9_]+$/.test(value.trim())
    ? translate('Use only letters, digits, hyphens and underscores.')
    : undefined;

// The server keeps a description up to this length.
const DESCRIPTION_LENGTH = 4096;

const descriptionLabels = {
  title: () => translate('Title'),
  instructions: () => translate('Instructions'),
  section: () => translate('Section name'),
};

/** The types to choose from, by where the question sits. */
const getTypeOptions = ({
  local,
  inGroup,
  layoutElements,
}: {
  local?: boolean;
  inGroup: boolean;
  layoutElements: boolean;
}) =>
  getQuestionTypeOptions().filter(({ value }) => {
    // Unsaved questions have nowhere to keep uploads yet, nor a group or
    // section to hold questions of its own; and a survey has no layout
    // elements.
    if (local) {
      return (
        !isQuestionFileType(value) &&
        value !== 'repeating_group' &&
        !isDisplayOnlyQuestionType(value)
      );
    }
    // A question inside a repeating group takes a plain value per row.
    if (inGroup) return REPEATING_GROUP_CHILD_TYPES.includes(value);
    // Only the forms of calls lay out titles, instructions and sections.
    return layoutElements || !isDisplayOnlyQuestionType(value);
  });

export const QuestionGeneralForm = ({
  values,
  checklist,
  local,
  countLimits,
  pageLimit,
  questionUuid,
}: {
  values: ChecklistQuestionForm;
  checklist?: AtLeast<Checklist, 'uuid' | 'url' | 'checklist_type'>;
  // The list a local question sits in sets its order.
  local?: boolean;
  // Whether the editor saves how many options or files an answer holds.
  countLimits?: boolean;
  // Whether the editor saves a page limit for PDF files.
  pageLimit?: boolean;
  // The saved question edited, whose own questions a group's rules name.
  questionUuid?: string;
}) => {
  const isOnboardingCustomer =
    checklist?.checklist_type === 'onboarding_customer';
  const isOnboardingIntent = checklist?.checklist_type === 'onboarding_intent';
  const [previewOpen, setPreviewOpen] = useState(true);
  const lock = useAnsweredLock();
  const { initialValues } = useFormState({
    subscription: { initialValues: true },
  });
  // On a form people have answered, a question stays optional: answers
  // given before would be missing it.
  const requiredLocked =
    lock.required &&
    !initialValues?.required &&
    !initialValues?.required_when_question;
  // One required only under a condition may lose it, and nothing more: a
  // condition changed, or required always, would ask more of them.
  const conditionLocked =
    lock.required &&
    !initialValues?.required &&
    Boolean(initialValues?.required_when_question);
  // Answers given while hidden stay hidden: only staff can show them.
  const hiddenLocked =
    Boolean(lock.hidden) && Boolean(initialValues?.hidden_from_applicant);
  const hidingOffered =
    !local &&
    canHideFromApplicant({
      checklistType: checklist?.checklist_type,
      questionType: values.question_type,
      parent: values.parent,
    });
  const formQuestions = useChecklistQuestions(
    hidingOffered ? checklist?.uuid : undefined,
  );
  const hiddenWithSection =
    values.question_type !== 'section' &&
    Boolean(values.section) &&
    Boolean(
      formQuestions?.find((q) => q.uuid === values.section)
        ?.hidden_from_applicant,
    );
  const hidingDescription = hiddenLocked
    ? translate(
        'People have answered while the answers were hidden from the applicant, so they stay hidden.',
      )
    : hiddenWithSection
      ? translate(
          'Its answers are already hidden from the applicant with its section.',
        )
      : values.question_type === 'section'
        ? translate(
            'The applicant team never sees the answers to the questions in this section, for example notes to the call team.',
          )
        : translate(
            'The applicant team never sees the answers, for example a note to the call team, even where they read the rest of this form.',
          );
  const displayOnly = isDisplayOnlyQuestionType(values.question_type);
  // Only a call's forms are exported and filled in by applicants and
  // reviewers; a layout element takes no answer, and a question of a
  // repeating group is answered and exported in the group's rows.
  const ownAnswer =
    isCallFormChecklistType(checklist?.checklist_type) &&
    !local &&
    !displayOnly &&
    !values.parent;
  // Only a NUMBER question of a call's form, outside a repeating group,
  // holds a sum; a sum is worked out, so it is never required.
  const sumOffered =
    values.question_type === 'number' &&
    isCallFormChecklistType(checklist?.checklist_type) &&
    !local &&
    !values.parent;
  const isSum = sumOffered && Boolean(values.sum_of?.length);
  // Required always or only under a condition, never both; only a call's
  // forms apply the condition to their answers.
  const requiredWhenOffered =
    isCallFormChecklistType(checklist?.checklist_type) &&
    !displayOnly &&
    !local &&
    !isSum &&
    !values.required;
  const form = useForm();
  // The switch reads as the save will leave it.
  useEffect(() => {
    if (isSum && values.required) {
      form.change('required', false);
    }
  }, [isSum, values.required, form]);
  const typeOptions = getTypeOptions({
    local,
    inGroup: Boolean(values.parent),
    layoutElements:
      isCallFormChecklistType(checklist?.checklist_type) || displayOnly,
  });

  return (
    <>
      {values.question_type === 'instructions' ? (
        <TextGroup
          name="description"
          placeholder={translate('Explain what the next questions ask...')}
          maxLength={DESCRIPTION_LENGTH}
          validate={requiredText}
          label={descriptionLabels.instructions()}
          required
          space={4}
        />
      ) : (
        <StringGroup
          name="description"
          placeholder={
            displayOnly ? undefined : translate('Type your question here...')
          }
          maxLength={150}
          validate={requiredText}
          label={
            descriptionLabels[values.question_type]?.() || translate('Question')
          }
          required
          space={4}
        />
      )}
      <TextGroup
        name="user_guidance"
        placeholder={translate('Input placeholder help text for user...')}
        maxLength={300}
        label={translate('User guidance')}
        space={4}
      />
      <SelectGroup
        name="question_type"
        options={typeOptions}
        validate={required}
        simpleValue
        label={translate('Question type')}
        required
        disabled={lock.answers}
        space={4}
      />
      {!local && (
        <QuestionGroupFields
          values={values}
          checklistUuid={checklist?.uuid}
          questionUuid={questionUuid}
        />
      )}
      {!displayOnly && (
        <BooleanGroup
          name="required"
          label={
            values.parent
              ? translate('Is required in every row?')
              : translate('Is required?')
          }
          disabled={requiredLocked || conditionLocked || isSum}
          description={
            isSum
              ? translate(
                  'A sum is worked out from its inputs, so it is never required: make its inputs required instead.',
                )
              : requiredLocked || conditionLocked
                ? translate(
                    'People have answered this form, so a question cannot become required.',
                  )
                : undefined
          }
          space={4}
        />
      )}
      {requiredWhenOffered && (
        <BooleanGroup
          name="required_when"
          label={
            values.parent
              ? translate('Required only in rows where…')
              : translate('Required only when…')
          }
          description={
            conditionLocked
              ? translate(
                  'People have answered this form, so the condition can only be removed.',
                )
              : translate(
                  'The question is shown either way; it must be answered only while another answer meets a condition.',
                )
          }
          disabled={requiredLocked}
          space={4}
        />
      )}
      {requiredWhenOffered && values.required_when && (
        <QuestionRequiredWhenFields
          values={values}
          checklistUuid={checklist?.uuid}
          questionUuid={questionUuid}
          disabled={requiredLocked || conditionLocked}
        />
      )}
      {hidingOffered && (
        <BooleanGroup
          name="hidden_from_applicant"
          label={translate('Hide answers from the applicant')}
          disabled={hiddenLocked}
          description={hidingDescription}
          space={4}
        />
      )}
      {!local && (
        <NumberGroup
          name="order"
          placeholder="0"
          min={0}
          label={translate('Question order')}
          space={4}
        />
      )}
      {['single_select', 'multi_select'].includes(values.question_type) ? (
        <>
          <QuestionAnswerOptions />
          {values.question_type === 'multi_select' && (
            <div className="mt-4">
              {countLimits && <YesNoOptionsWarning options={values.options} />}
              {countLimits && (
                <AnsweredFields>
                  <QuestionSelectionFields values={values} />
                </AnsweredFields>
              )}
            </div>
          )}
        </>
      ) : RANGE_QUESTION_TYPES.includes(values.question_type) ? (
        <>
          <AnsweredFields>
            <NumberGroup
              name="min_value"
              placeholder="0"
              label={translate('Min value')}
              space={4}
            />
            <NumberGroup
              name="max_value"
              label={translate('Max value')}
              placeholder="0"
              validate={notBelowMin}
              space={4}
            />
            {values.question_type === 'number' && (
              <BooleanGroup
                name="integer_only"
                label={translate('Whole numbers only')}
                space={4}
              />
            )}
          </AnsweredFields>
          {sumOffered && (
            <QuestionSumFields
              checklistUuid={checklist?.uuid}
              questionUuid={questionUuid}
            />
          )}
        </>
      ) : TEXT_LENGTH_QUESTION_TYPES.includes(values.question_type) ? (
        <AnsweredFields>
          <NumberGroup
            name="min_length"
            min={1}
            validate={wholeAtLeastOne}
            label={translate('Minimum length')}
            help={translate('In characters. Leave empty for no minimum.')}
            helpEnd
            space={4}
          />
          <NumberGroup
            name="max_length"
            min={1}
            label={translate('Maximum length')}
            help={translate('In characters. Leave empty for no limit.')}
            helpEnd
            validate={notBelowMinLength}
            space={4}
          />
        </AnsweredFields>
      ) : values.question_type === 'likert' ? (
        <>
          <QuestionLikertFields />
          <hr className="my-4 border-secondary" />
          <div
            className="bg-tertiary dark:bg-quaternary border border-secondary rounded-lg p-2.5 mb-4"
            style={{ borderColor: 'var(--border-secondary)' }}
          >
            <div
              role="button"
              tabIndex={0}
              className="flex justify-between items-center cursor-pointer"
              onClick={() => setPreviewOpen((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPreviewOpen((v) => !v);
                }
              }}
              aria-expanded={previewOpen}
            >
              <span className="text-sm text-secondary font-semibold">
                {translate('Preview')}
              </span>
              <ButtonCaret isOpen={previewOpen} />
            </div>
            {previewOpen && (
              <>
                <hr className="my-2.5 border-secondary" />
                <LikertPreview
                  config={{
                    likert_scale_length: values.likert_scale_length,
                    likert_low_label: values.likert_low_label,
                    likert_high_label: values.likert_high_label,
                    likert_allow_na: values.likert_allow_na,
                  }}
                />
              </>
            )}
          </div>
        </>
      ) : values.question_type === 'rich_text' ? (
        <QuestionRichTextFields />
      ) : ['file', 'multiple_files'].includes(values.question_type) ? (
        <AnsweredFields>
          <QuestionFileFields
            multiple={values.question_type === 'multiple_files'}
            required={values.required}
            countLimits={countLimits}
            pageLimit={pageLimit}
            pdfOnly={isPdfOnly(
              values.allowed_file_types,
              values.allowed_mime_types,
            )}
          />
        </AnsweredFields>
      ) : null}
      {ownAnswer && (
        <StringGroup
          name="export_alias"
          placeholder={translate('e.g., pi_name')}
          maxLength={100}
          validate={slug}
          label={translate('Export alias')}
          help={translate(
            "Heads the column of this question's answers in exports, in place of the question text. Unique within the form.",
          )}
          space={4}
        />
      )}
      {/* Filled in from the profile or from a step, not both. One left from
          before a change of type, which the new type cannot have, is not
          saved and does not count. */}
      {ownAnswer &&
        !(
          values.prefill_from &&
          PREFILL_QUESTION_TYPES.includes(values.question_type)
        ) &&
        AUTOFILL_QUESTION_TYPES.includes(values.question_type) && (
          <SelectGroup
            name="autofill_source"
            options={getAutofillSourceOptions()}
            simpleValue
            placeholder={translate('None')}
            label={translate('Fill in from profile')}
            description={translate(
              'An unanswered question shows this value from the profile of the person filling in the form. They can change it before they save.',
            )}
            space={4}
          />
        )}
      {ownAnswer &&
        !isSum &&
        !(
          values.autofill_source &&
          AUTOFILL_QUESTION_TYPES.includes(values.question_type)
        ) &&
        PREFILL_QUESTION_TYPES.includes(values.question_type) && (
          <QuestionPrefillField
            values={values}
            hidden={
              Boolean(hidingOffered && values.hidden_from_applicant) ||
              hiddenWithSection
            }
          />
        )}
      {isOnboardingCustomer && (
        <StringGroup
          name="maps_to_customer_field"
          placeholder="e.g., vat_code"
          required
          label={translate('Customer field mapping for onboarding')}
          space={4}
          help={translate(
            "Customer model field name to map this answer to the Customer object (e.g., 'registration_code', 'email', 'vat_code').",
          )}
        />
      )}
      {isOnboardingIntent && (
        <StringGroup
          name="intent_field"
          placeholder="e.g., intent"
          required
          label={translate('Intent field mapping for onboarding')}
          space={4}
          help={translate(
            "Intent/purpose field to map the answer to the verification metadata (e.g., 'intent', 'registration_purpose').",
          )}
        />
      )}
    </>
  );
};
