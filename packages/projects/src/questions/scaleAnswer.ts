import { translate } from 'waldur-i18n-runtime';

import { getLikertOptions } from './LikertField';
import { LikertScaleLength } from './types';

/** What placing an answer on its scale needs: a feedback answer carries it,
 * and so does a checklist question with its answer. */
interface ScaleAnswer {
  question_type?: string;
  answer: unknown;
  max_value?: string | null;
  likert_scale_length?: number | null;
  likert_low_label?: string | null;
  likert_high_label?: string | null;
}

/** A rating or likert answer on its scale, e.g. "7 / 10" or "Agree (4/5)". */
export const formatScaleAnswer = (answer: ScaleAnswer) => {
  const value = answer.answer;
  if (answer.question_type === 'rating' && value != null) {
    return answer.max_value != null
      ? `${value} / ${Number(answer.max_value)}`
      : String(value);
  }
  if (answer.question_type === 'likert' && value != null) {
    if (value === 'na') return translate('N/A');
    const options = getLikertOptions({
      likert_scale_length: (answer.likert_scale_length ??
        5) as LikertScaleLength,
      likert_low_label: answer.likert_low_label ?? undefined,
      likert_high_label: answer.likert_high_label ?? undefined,
    }).filter((option) => option.value !== 'na');
    const index = Number(value);
    return `${options[index]?.label ?? value} (${index + 1}/${options.length})`;
  }
  return undefined;
};
