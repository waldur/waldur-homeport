import { FieldRenderProps } from 'react-final-form';
import { NumberField } from 'waldur-form';
import { SegmentedControl } from 'waldur-ui';

import { ratingScale, ratingScores } from './questionTypes';

/** A row of buttons holds this many scores; beyond it a score is typed. */
const MAX_SEGMENTS = 11;

/** A score as people write it: 4, 2.5. */
const formatScore = (value: number) => String(Number(value.toFixed(2)));

/**
 * A rating question's answer on the question's scale (`ratingScale`): picked
 * from a row of the scale's scores where they fit in one, else typed in a
 * number box held to the scale's range and step. A scale with no step is
 * typed, as any number in its range is a score.
 */
export const RatingField = ({
  question,
  input,
  meta,
  disabled,
  ...rest
}: FieldRenderProps<any> & { question: unknown; disabled?: boolean }) => {
  const scale = ratingScale(question);
  const scores = ratingScores(scale);
  if (!scores || scores.length > MAX_SEGMENTS) {
    return (
      <NumberField
        input={input}
        meta={meta}
        disabled={disabled}
        {...(scale.step
          ? {
              min: scale.min ?? undefined,
              max: scale.max ?? undefined,
              step: scale.step,
            }
          : {})}
        {...rest}
      />
    );
  }
  const value =
    input.value === null || input.value === undefined || input.value === ''
      ? ''
      : String(Number(input.value));
  return (
    <SegmentedControl<string>
      size="sm"
      options={scores.map((score) => ({
        value: String(score),
        label: formatScore(score),
      }))}
      value={value}
      disabled={disabled}
      onValueChange={(next) => input.onChange(Number(next))}
      onBlur={input.onBlur}
      onFocus={input.onFocus}
    />
  );
};
