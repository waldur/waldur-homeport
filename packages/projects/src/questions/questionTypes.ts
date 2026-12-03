import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QuestionTypeEnum } from 'waldur-js-client';

export const isQuestionSelectType = (questionType) =>
  ['single_select', 'multi_select'].includes(questionType);

export const isQuestionLikertType = (questionType) => questionType === 'likert';

export const isQuestionFileType = (questionType) =>
  ['file', 'multiple_files'].includes(questionType);

// The types the backend keeps a min and max for, and checks answers against.
export const RANGE_QUESTION_TYPES: QuestionTypeEnum[] = [
  'number',
  'year',
  'rating',
];

export const useQuestionNumberValidator = (question) =>
  useMemo(
    () => (value) => {
      // Number(null) and Number('') are 0, which would fail a range like 1-5
      // for an optional question the respondent cleared.
      if (value === null || value === '') return undefined;
      const v = Number(value);
      if (
        (!v && v !== 0) ||
        !RANGE_QUESTION_TYPES.includes(question.question_type)
      )
        return undefined;
      const max = question.max_value ? Number(question.max_value) : null;
      const min = question.min_value ? Number(question.min_value) : null;

      if (min !== null && max !== null) {
        if (v < min || v > max) {
          return translate('Must be between {n} and {m}.', {
            n: Number(min),
            m: Number(max),
          });
        }
      } else if (min !== null && v < min) {
        return translate('Must be greater than or equal to {n}.', {
          n: Number(min),
        });
      } else if (max !== null && v > max) {
        return translate('Must be less than or equal to {n}.', {
          n: Number(max),
        });
      }
      return undefined;
    },
    [question],
  );
