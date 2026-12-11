import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QuestionTypeEnum } from 'waldur-js-client';

export const isQuestionSelectType = (questionType) =>
  ['single_select', 'multi_select'].includes(questionType);

export const isQuestionLikertType = (questionType) => questionType === 'likert';

export const isQuestionFileType = (questionType) =>
  ['file', 'multiple_files'].includes(questionType);

// A title, instructions or section: shown, never answered.
export const isQuestionDisplayOnlyType = (questionType) =>
  ['title', 'instructions', 'section'].includes(questionType);

// The types the backend keeps a min and max for, and checks answers against.
export const RANGE_QUESTION_TYPES: QuestionTypeEnum[] = [
  'number',
  'year',
  'rating',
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
