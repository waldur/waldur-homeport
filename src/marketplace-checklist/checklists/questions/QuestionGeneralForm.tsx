import { useState } from 'react';
import { Checklist } from 'waldur-js-client';

import { ButtonCaret } from 'waldur-ui';

import { AtLeast } from '@/core/types';
import { required } from '@/core/validators';
import {
  StringGroup,
  TextGroup,
  SelectGroup,
  BooleanGroup,
  NumberGroup,
} from '@/form';
import { translate } from '@/i18n';
import { LikertPreview } from '@/marketplace-checklist/LikertField';
import { ChecklistQuestionForm } from '@/marketplace-checklist/types';
import {
  isCallFormChecklistType,
  isDisplayOnlyQuestionType,
  isQuestionFileType,
  questionTypeOptions,
  RANGE_QUESTION_TYPES,
  REPEATING_GROUP_CHILD_TYPES,
} from '@/marketplace-checklist/utils';

import { isPdfOnly } from './pdfOnly';
import { QuestionAnswerOptions } from './QuestionAnswerOptions';
import { QuestionFileFields } from './QuestionFileFields';
import { QuestionGroupFields } from './QuestionGroupFields';
import { QuestionLikertFields } from './QuestionLikertFields';
import { QuestionRichTextFields } from './QuestionRichTextFields';
import {
  QuestionSelectionFields,
  YesNoOptionsWarning,
} from './QuestionSelectionFields';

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

// Unsaved questions have nowhere to keep uploads yet, nor a group or section
// to hold questions of its own; and a survey has no layout elements.
const localQuestionTypeOptions = questionTypeOptions.filter(
  (option) =>
    !isQuestionFileType(option.value) &&
    option.value !== 'repeating_group' &&
    !isDisplayOnlyQuestionType(option.value),
);

// The server keeps a description up to this length.
const DESCRIPTION_LENGTH = 4096;

const descriptionLabels = {
  title: () => translate('Title'),
  instructions: () => translate('Instructions'),
  section: () => translate('Section name'),
};

// Only the forms of calls lay out titles, instructions and sections.
const answerTypeOptions = questionTypeOptions.filter(
  (option) => !isDisplayOnlyQuestionType(option.value),
);

// A question inside a repeating group takes a plain value per row.
const groupChildTypeOptions = questionTypeOptions.filter((option) =>
  REPEATING_GROUP_CHILD_TYPES.includes(option.value),
);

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
  const displayOnly = isDisplayOnlyQuestionType(values.question_type);
  const typeOptions = local
    ? localQuestionTypeOptions
    : values.parent
      ? groupChildTypeOptions
      : isCallFormChecklistType(checklist?.checklist_type) || displayOnly
        ? questionTypeOptions
        : answerTypeOptions;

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
              {countLimits && <QuestionSelectionFields values={values} />}
            </div>
          )}
        </>
      ) : RANGE_QUESTION_TYPES.includes(values.question_type) ? (
        <>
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
        </>
      ) : values.question_type === 'likert' ? (
        <>
          <QuestionLikertFields />
          <hr className="my-4" />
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
                <hr className="my-2.5" />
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
      ) : null}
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
