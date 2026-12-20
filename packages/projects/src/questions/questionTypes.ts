import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  AutofillSourceEnum,
  ChecklistOperators,
  ChecklistTypeEnum,
  QuestionTypeEnum,
} from 'waldur-js-client';

export const isQuestionSelectType = (questionType) =>
  ['single_select', 'multi_select'].includes(questionType);

export const isQuestionLikertType = (questionType) => questionType === 'likert';

export const isQuestionFileType = (questionType) =>
  ['file', 'multiple_files'].includes(questionType);

// Shown in a form but never answered: their text is the question's
// description. The server keeps them from being required or depended on.
const DISPLAY_ONLY_QUESTION_TYPES: QuestionTypeEnum[] = [
  'title',
  'instructions',
  'section',
];

export const isDisplayOnlyQuestionType = (questionType?: string | null) =>
  DISPLAY_ONLY_QUESTION_TYPES.includes(questionType as QuestionTypeEnum);

// The types whose answer the server lets a profile value fill in: one line
// of text.
export const AUTOFILL_QUESTION_TYPES: QuestionTypeEnum[] = [
  'text_input',
  'text_area',
  'email',
  'phone_number',
];

/** The profile fields a question's answer may be filled in from. */
export const getAutofillSourceOptions = (): Array<{
  value: AutofillSourceEnum;
  label: string;
}> => [
  { value: 'full_name', label: translate('Full name') },
  { value: 'first_name', label: translate('First name') },
  { value: 'last_name', label: translate('Last name') },
  { value: 'email', label: translate('Email') },
  { value: 'phone_number', label: translate('Phone number') },
  { value: 'organization', label: translate('Organization') },
  { value: 'job_title', label: translate('Job title') },
  { value: 'orcid', label: translate('ORCID') },
];

// The types the backend keeps a min and max for, and checks answers against.
export const RANGE_QUESTION_TYPES: QuestionTypeEnum[] = [
  'number',
  'year',
  'rating',
];

// The types a question inside a repeating group may take: a plain value per
// row, as the server allows.
export const REPEATING_GROUP_CHILD_TYPES: QuestionTypeEnum[] = [
  'boolean',
  'single_select',
  'multi_select',
  'text_input',
  'text_area',
  'number',
  'date',
  'phone_number',
  'year',
  'email',
  'url',
  'country',
  'datetime',
  'rich_text',
];

// The types calls use as forms: only these may belong to an organization,
// which limits them to that organization's own calls.
const CALL_FORM_CHECKLIST_TYPES: ChecklistTypeEnum[] = [
  'proposal_compliance',
  'workflow_step',
  'resource_request',
];

export const isCallFormChecklistType = (type?: ChecklistTypeEnum | null) =>
  !!type && CALL_FORM_CHECKLIST_TYPES.includes(type);

/**
 * Whether a question's answers can be kept from the applicant: in a form
 * evaluators fill in, a question with an answer of its own, a section or a
 * repeating group. A question of a group is answered in the group's answer.
 */
export const canHideFromApplicant = ({
  checklistType,
  questionType,
  parent,
}: {
  checklistType?: ChecklistTypeEnum | null;
  questionType?: string | null;
  parent?: string | null;
}) =>
  checklistType === 'workflow_step' &&
  !parent &&
  questionType !== 'title' &&
  questionType !== 'instructions';

interface HidingQuestion {
  uuid?: string;
  hidden_from_applicant?: boolean;
  section?: string | null;
  parent?: string | null;
}

/**
 * Whether the applicant is kept from a question's answers: by its own
 * setting, its section's, or those of the repeating group it belongs to.
 */
export const answersHiddenFromApplicant = (
  question: HidingQuestion,
  questions: HidingQuestion[],
) => {
  const byUuid = new Map(questions.map((q) => [q.uuid, q]));
  const hidden = (q?: HidingQuestion) =>
    Boolean(
      q &&
      (q.hidden_from_applicant ||
        (q.section && byUuid.get(q.section)?.hidden_from_applicant)),
    );
  return hidden(question) || hidden(byUuid.get(question.parent ?? undefined));
};

/**
 * A function, not a list: a micro-app loads this before its language. Keyed
 * by every type the API has, so a type it adds fails to compile until it is
 * named here and can be chosen for a question.
 */
export const getQuestionTypeOptions = (): Array<{
  label;
  value: QuestionTypeEnum;
}> => {
  const labels: Record<QuestionTypeEnum, string> = {
    text_input: translate('Text input'),
    text_area: translate('Text area'),
    number: translate('Number'),
    boolean: translate('Boolean'),
    single_select: translate('Single select'),
    multi_select: translate('Multi select'),
    date: translate('Date'),
    datetime: translate('Date and time'),
    file: translate('File'),
    multiple_files: translate('Multiple files'),
    email: translate('Email'),
    phone_number: translate('Phone number'),
    url: translate('URL'),
    year: translate('Year'),
    country: translate('Country'),
    rating: translate('Rating'),
    likert: translate('Likert scale'),
    rich_text: translate('Rich text'),
    repeating_group: translate('Repeating group'),
    title: translate('Title'),
    instructions: translate('Instructions'),
    section: translate('Section'),
  };
  return (Object.keys(labels) as QuestionTypeEnum[]).map((value) => ({
    label: labels[value],
    value,
  }));
};

export const getConditionOperatorOptions = (): Array<{
  label;
  value: ChecklistOperators;
  compatible: QuestionTypeEnum[] | 'all';
}> => [
  {
    label: translate('Exact match'),
    value: 'equals',
    compatible: ['boolean', 'date', 'number', 'likert'],
  },
  {
    label: translate('Not equal to'),
    value: 'not_equals',
    compatible: ['boolean', 'date', 'number', 'likert'],
  },
  {
    label: translate('Text contains substring'),
    value: 'contains',
    compatible: ['text_input', 'text_area'],
  },
  {
    label: translate('Value exists in list'),
    value: 'in',
    compatible: ['single_select', 'multi_select'],
  },
  {
    label: translate('Value does not exist in list'),
    value: 'not_in',
    compatible: ['single_select', 'multi_select'],
  },
  {
    label: translate('Has any answer'),
    value: 'not_empty',
    compatible: 'all',
  },
];

/** A question's bound as a number, or null when it has none. */
const questionBound = (bound: unknown): number | null =>
  bound === null || bound === undefined || bound === '' ? null : Number(bound);

/** The question's range, for the types that have one. */
const questionRange = (question) =>
  RANGE_QUESTION_TYPES.includes(question?.question_type)
    ? {
        min: questionBound(question.min_value),
        max: questionBound(question.max_value),
      }
    : { min: null, max: null };

/** The scores a rating question takes: from `min` to `max` (null where the
 * question sets no bound) in steps of `step`. */
export interface RatingScale {
  min: number | null;
  max: number | null;
  /** Null while the scale says no step: any number in the range. */
  step: number | null;
}

/**
 * The step between a rating question's scores. The API returns none yet:
 * waldur/waldur-mastermind#1725 adds the question's effective step (the
 * call's review score step where the question sets none) to
 * `step_checklist`. Reading it here is all the form needs to offer the
 * scale's scores and refuse a score off them.
 */
const ratingStep = (): number | null => null;

/** The scale a rating question is scored on, as the API returns it. */
export const ratingScale = (question): RatingScale => ({
  ...questionRange(question),
  step: ratingStep(),
});

// Scales have at most two decimals: counted in hundredths, sums stay exact.
const hundredths = (value: number) => Math.round(value * 100);

/** Every score of a scale, lowest first; null for a scale without a range
 * or a step, whose scores cannot be listed. */
export const ratingScores = (scale: RatingScale): number[] | null => {
  if (scale.min === null || scale.max === null || !scale.step) return null;
  const step = hundredths(scale.step);
  if (step <= 0) return null;
  const scores = [];
  for (
    let at = hundredths(scale.min);
    at <= hundredths(scale.max);
    at += step
  ) {
    scores.push(at / 100);
  }
  return scores;
};

/** Why a score in the range is off the scale's step; undefined when it is
 * on it, or the scale has no step. */
export const ratingStepError = (
  value: number,
  scale: RatingScale,
): string | undefined => {
  if (!scale.step || hundredths(scale.step) <= 0) return undefined;
  const from = scale.min ?? 0;
  return (hundredths(value) - hundredths(from)) % hundredths(scale.step) === 0
    ? undefined
    : translate('Must be a score in steps of {step}.', { step: scale.step });
};

/** What an answer must be, as a hint shown with the field: "Between 1000
 * and 100000". Undefined for a question without a range. */
export const getQuestionRangeHint = (question): string | undefined => {
  const { min, max } = questionRange(question);
  if (min !== null && max !== null) {
    return translate('Between {min} and {max}', { min, max });
  }
  if (min !== null) {
    return translate('At least {min}', { min });
  }
  if (max !== null) {
    return translate('At most {max}', { max });
  }
  return undefined;
};

export const useQuestionNumberValidator = (question) =>
  useMemo(
    () => (value) => {
      // Number(null) and Number('') are 0, which would fail a range like 1-5
      // for an optional question the respondent cleared.
      if (value === null || value === undefined || value === '') {
        return undefined;
      }
      if (!RANGE_QUESTION_TYPES.includes(question.question_type)) {
        return undefined;
      }
      const v = Number(value);
      // What is not a number is outside any range: the message names the
      // range, or asks for a number when the question has none.
      const notNumber = Number.isNaN(v);
      const { min, max } = questionRange(question);

      if (min !== null && max !== null) {
        if (notNumber || v < min || v > max) {
          return translate('Must be between {n} and {m}.', { n: min, m: max });
        }
      } else if (min !== null) {
        if (notNumber || v < min) {
          return translate('Must be greater than or equal to {n}.', {
            n: min,
          });
        }
      } else if (max !== null) {
        if (notNumber || v > max) {
          return translate('Must be less than or equal to {n}.', { n: max });
        }
      } else if (notNumber) {
        return translate('Enter a number.');
      }
      if (question.question_type === 'rating') {
        return ratingStepError(v, ratingScale(question));
      }
      return undefined;
    },
    [question],
  );

/** A question's count limit (min_selections, max_files_count, ...) as a
 * number, or null when it has none. */
const countLimit = (limit: unknown): number | null =>
  limit === null || limit === undefined || limit === '' ? null : Number(limit);

/** An option UUID however it is written: with or without dashes, any case. */
const optionKey = (value: unknown) =>
  String(value).replace(/-/g, '').toLowerCase();

/** The most options a multi-select's answer may choose, or null. */
export const getMaxSelections = (question): number | null =>
  question?.question_type === 'multi_select'
    ? countLimit(question.max_selections)
    : null;

/** How many options a multi-select's answer chooses, as "Choose up to 2
 * options."; undefined for a question without a count. */
export const getSelectionCountHint = (question): string | undefined => {
  if (question?.question_type !== 'multi_select') return undefined;
  const min = countLimit(question.min_selections);
  const max = countLimit(question.max_selections);
  if (min !== null && max !== null) {
    if (min === max) {
      return min === 1
        ? translate('Choose one option.')
        : translate('Choose {count} options.', { count: min });
    }
    return translate('Choose {min} to {max} options.', { min, max });
  }
  if (max !== null) {
    return max === 1
      ? translate('Choose up to one option.')
      : translate('Choose up to {count} options.', { count: max });
  }
  if (min !== null) {
    return min === 1
      ? translate('Choose at least one option.')
      : translate('Choose at least {count} options.', { count: min });
  }
  return undefined;
};

/** The characters of a text answer as the server counts them: one per code
 * point, so a character outside the basic plane (an emoji) counts once,
 * where a JavaScript string's length counts two. */
export const countCharacters = (value: unknown): number =>
  typeof value === 'string' ? Array.from(value).length : 0;

/** The most characters a rich text answer may have, or null. */
const getCharacterLimit = (question): number | null =>
  question?.question_type === 'rich_text'
    ? countLimit(question.rich_text_char_limit)
    : null;

/** A rich text answer's length against its limit, as "120 / 500
 * characters"; undefined for a question without a limit. */
export const getCharacterLimitHint = (
  question,
  value: unknown,
): string | undefined => {
  const limit = getCharacterLimit(question);
  if (limit === null) return undefined;
  return translate('{count} / {limit} characters', {
    count: countCharacters(value),
    limit,
  });
};

/** Why a rich text answer is too long, as the server refuses it on save;
 * undefined when it is not. */
export const getCharacterLimitError = (
  question,
  value: unknown,
): string | undefined => {
  const limit = getCharacterLimit(question);
  if (limit === null || countCharacters(value) <= limit) return undefined;
  return translate('At most {limit} characters.', { limit });
};

/** The fewest files a multiple-files answer needs, as "Upload at least 2
 * files."; undefined for a question without a minimum. */
export const getFilesCountHint = (question): string | undefined => {
  if (question?.question_type !== 'multiple_files') return undefined;
  const min = countLimit(question.min_files_count);
  if (min === null) return undefined;
  return min === 1
    ? translate('Upload at least one file.')
    : translate('Upload at least {count} files.', { count: min });
};

/** Why a multi-select's answer chooses too many options, as the server
 * refuses it on save; undefined when it does not. An option chosen twice
 * counts once. */
export const getSelectionCountError = (
  question,
  value: unknown,
): string | undefined => {
  const max = getMaxSelections(question);
  if (max === null || !Array.isArray(value)) return undefined;
  const count = new Set(value.map(optionKey)).size;
  if (count <= max) return undefined;
  return max === 1
    ? translate('Choose at most one option.')
    : translate('Choose at most {count} options.', { count: max });
};

/**
 * Whether an answer holds as many options or files as the question needs
 * to count as answered (min_selections, min_files_count). Fewer may be saved
 * in a draft, but the question stays unanswered, as the server counts it:
 * only the question's own options, each once. A question without a minimum
 * needs none.
 */
export const isAnswerCountMet = (question, value: unknown): boolean => {
  const type = question?.question_type;
  if (type === 'multi_select') {
    const min = countLimit(question.min_selections);
    if (min === null) return true;
    if (!Array.isArray(value)) return false;
    const options = new Set(
      (question.question_options || []).map((option) => optionKey(option.uuid)),
    );
    const chosen = new Set(value.map(optionKey));
    return [...chosen].filter((key) => options.has(key)).length >= min;
  }
  if (type === 'multiple_files') {
    const min = countLimit(question.min_files_count);
    if (min === null) return true;
    return Array.isArray(value) && value.length >= min;
  }
  return true;
};

// A checklist multi-select's menu stays open for several picks in a row, as
// every multi-select's does: its options carry checkboxes. In a long form an
// open menu covers the questions below it, so it closes when the page scrolls
// under it. Scrolling the menu's own list keeps it open.
const isOutsideSelectMenu = (event: Event) =>
  !(
    event.target instanceof Element &&
    event.target.closest('[data-slot="select-menu"]')
  );

/** The props of every checklist multi-select, whichever form it is in. */
export const CHECKLIST_MULTI_SELECT_PROPS = {
  closeMenuOnScroll: isOutsideSelectMenu,
};
