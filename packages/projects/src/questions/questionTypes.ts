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
