import { FC } from 'react';
import { FieldRenderProps } from 'react-final-form';

import { FormField, FormLabel, FormText, NumberInput } from 'waldur-ui';

import { translate } from '@/i18n';
import {
  DEFAULT_REVIEW_SCALE,
  formatScoreNumber,
  ReviewScale,
  scaleScores,
} from '@/proposals/review/reviewScale';

/** A scale as the dialog edits it: each value as typed until it is saved. */
export type ReviewScaleDraft = Record<keyof ReviewScale, number | string>;

const PARTS: { key: keyof ReviewScale; label: () => string; min: number }[] = [
  { key: 'min', label: () => translate('Lowest score'), min: 0 },
  { key: 'max', label: () => translate('Highest score'), min: 0 },
  { key: 'step', label: () => translate('Step'), min: 0.01 },
];

/** The highest score a call may set, as the backend allows. */
const LIMIT = 100;

const hasTwoDecimalsAtMost = (value: number) =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-9;

/** The draft as numbers; null while one of them is not a number. */
export const parseReviewScale = (
  draft: ReviewScaleDraft | null | undefined,
): ReviewScale | null => {
  if (!draft) return null;
  const values = PARTS.map(({ key }) =>
    draft[key] === '' || draft[key] === null || draft[key] === undefined
      ? NaN
      : Number(draft[key]),
  );
  if (values.some((value) => !Number.isFinite(value))) return null;
  const [min, max, step] = values;
  return { min, max, step };
};

/** Why the draft cannot be a call's scale, as the backend checks it. */
export const validateReviewScale = (draft: ReviewScaleDraft) => {
  const scale = parseReviewScale(draft);
  if (!scale) {
    return translate('Enter the lowest score, the highest score and the step.');
  }
  if (![scale.min, scale.max, scale.step].every(hasTwoDecimalsAtMost)) {
    return translate('Use at most two decimals.');
  }
  if (scale.min < 0) return translate('The lowest score cannot be below 0.');
  if (scale.max > LIMIT) {
    return translate('The highest score cannot be above {limit}.', {
      limit: LIMIT,
    });
  }
  if (scale.step < 0.01) return translate('The step must be at least 0.01.');
  if (scale.min >= scale.max) {
    return translate('The highest score must be above the lowest score.');
  }
  const range = Math.round((scale.max - scale.min) * 100);
  if (range % Math.round(scale.step * 100)) {
    return translate(
      'The step must divide the range from the lowest to the highest score.',
    );
  }
  return undefined;
};

/** The scores a scale offers, the middle elided past a dozen: 0, 0.5, 1, …, 5. */
const listScores = (scale: ReviewScale) => {
  const scores = scaleScores(scale).map(formatScoreNumber);
  return scores.length <= 12
    ? scores.join(', ')
    : [...scores.slice(0, 3), '…', scores[scores.length - 1]].join(', ');
};

/** Edits a call's review score scale: its lowest and highest score and step. */
export const ReviewScaleField: FC<FieldRenderProps<ReviewScaleDraft>> = ({
  input,
  meta,
}) => {
  const draft = input.value || DEFAULT_REVIEW_SCALE;
  const scale = parseReviewScale(draft);
  const error = meta.error;
  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {PARTS.map(({ key, label, min }) => (
          <FormField key={key}>
            <FormLabel>{label()}</FormLabel>
            <NumberInput
              value={draft[key]}
              min={min}
              max={LIMIT}
              // Any decimal may be typed; the scale's own rules are checked
              // as a whole, below the inputs.
              step="any"
              showSteppers={false}
              onValueChange={(next) =>
                input.onChange({ ...draft, [key]: next })
              }
            />
          </FormField>
        ))}
      </div>
      <FormText
        as="div"
        variant={error ? 'danger' : 'muted'}
        className="mt-2"
        role={error ? 'alert' : undefined}
      >
        {error ??
          (scale &&
            translate('Reviewers score from: {scores}', {
              scores: listScores(scale),
            }))}
      </FormText>
    </div>
  );
};
