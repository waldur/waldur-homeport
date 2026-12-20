import { useContext, useId, useRef } from 'react';
import { FieldRenderProps } from 'react-final-form';
import { NumberField, useFormGroupA11y } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, FormText, SegmentedControl } from 'waldur-ui';

import { AnswerErrorIdContext } from './answerComponents';
import {
  answerErrorId,
  ratingScale,
  ratingScores,
  sameScore,
} from './questionTypes';

/** A row of buttons holds this many scores; beyond it a score is typed. */
const MAX_SEGMENTS = 11;

/** A score as people write it: 4, 2.5, 0.125. */
const formatScore = (value: number) => String(Number(value.toFixed(4)));

/**
 * The score given, marked so it reads at a glance: the brand fill and a
 * heavier weight while it can be changed; on a read-only form, where every
 * segment takes the disabled grey, a brand edge and text on a pale brand
 * tint, so the score a submitted report gave stays legible. Only here, not
 * in SegmentedControl's own neutral look, which its other callers (table
 * and chart toolbars) keep.
 */
export const RATING_SEGMENT_CLASS_NAME = [
  'data-[state=checked]:bg-brand-solid data-[state=checked]:hover:bg-brand-solid data-[state=checked]:focus-visible:bg-brand-solid data-[state=checked]:active:bg-brand-solid data-[state=checked]:text-[var(--btn-primary-text)] data-[state=checked]:font-semibold',
  'disabled:data-[state=checked]:bg-brand-subtle disabled:data-[state=checked]:text-brand disabled:data-[state=checked]:shadow-[inset_0_0_0_1px_var(--text-brand)]',
].join(' ');

/**
 * A rating question's answer on the question's scale (`ratingScale`): picked
 * from a row of the scale's scores, a radio group, where they fit in one
 * (1 to 5 in whole points, 0 to 5 in halves); else typed in a number box
 * held to the scale's range and step, as for a scale with no range. The
 * answer is kept as a number. One off the scale, saved before the scale
 * changed, is shown as it is, never rounded to a score, and its field says
 * what it must be. A radio cannot be unchecked, so an optional rating has a
 * button that clears it: no answer, as an emptied box gives.
 */
export const RatingField = ({
  question,
  input,
  meta,
  disabled,
  ...rest
}: FieldRenderProps<any> & {
  question: { description?: string; required?: boolean } | undefined;
  disabled?: boolean;
}) => {
  const { labelId } = useFormGroupA11y();
  const offScaleId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  // The error under the field, where ChecklistQuestionInput renders one.
  const errorId = useContext(AnswerErrorIdContext);
  const scale = ratingScale(question);
  const scores = ratingScores(scale);
  if (!scores?.length || scores.length > MAX_SEGMENTS) {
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
  const given =
    input.value === null || input.value === undefined || input.value === ''
      ? null
      : Number(input.value);
  const checked =
    given === null
      ? undefined
      : scores.find((score) => sameScore(score, given));
  const offScale = given !== null && checked === undefined;
  // The error as ChecklistQuestionInput's AnswerError shows it: the check's,
  // else the server's refusal of the value last saved.
  const invalid = Boolean(
    !disabled &&
      typeof meta.error === 'string' &&
      (meta.touched || !meta.active)
      ? meta.error
      : !meta.dirtySinceLastSubmit && meta.submitError,
  );
  const describedBy = [
    invalid && errorId === answerErrorId(input.name) && errorId,
    offScale && offScaleId,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <SegmentedControl<string>
          ref={groupRef}
          size="sm"
          {...(labelId
            ? { 'aria-labelledby': labelId }
            : { 'aria-label': question?.description || translate('Score') })}
          aria-required={(question?.required && !disabled) || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy || undefined}
          itemClassName={RATING_SEGMENT_CLASS_NAME}
          options={scores.map((score) => ({
            value: String(score),
            label: formatScore(score),
          }))}
          value={checked === undefined ? '' : String(checked)}
          disabled={disabled}
          onValueChange={(next) => input.onChange(Number(next))}
          onBlur={input.onBlur}
          onFocus={input.onFocus}
        />
        {!question?.required && !disabled && given !== null && (
          <BaseButton
            variant="text-primary"
            size="sm"
            label={translate('Clear score')}
            // Which score it clears, for a screen reader.
            aria-describedby={labelId}
            onClick={() => {
              input.onChange(null);
              // The button goes with the score: focus stays in the field.
              groupRef.current
                ?.querySelector<HTMLElement>('[role="radio"]')
                ?.focus();
            }}
          />
        )}
      </div>
      {offScale && (
        <FormText
          as="div"
          variant="muted"
          id={offScaleId}
          data-testid="rating-off-scale"
        >
          {translate('Score given: {score}', { score: String(given) })}
        </FormText>
      )}
    </>
  );
};
