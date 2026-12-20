import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import { FormGroup } from 'waldur-form';

import { AnswerErrorIdContext } from './answerComponents';
import {
  answerErrorId,
  ratingScale,
  ratingScores,
  ratingStepError,
  useQuestionNumberValidator,
} from './questionTypes';
import { RATING_SEGMENT_CLASS_NAME, RatingField } from './RatingField';

const rating = { question_type: 'rating', min_value: '1', max_value: '5' };

const halves = {
  question_type: 'rating',
  description: 'Overall score',
  min_value: '0.00',
  max_value: '5.00',
  step_value: '0.50',
};

describe('ratingScale', () => {
  it('reads the range and step the API returns', () => {
    expect(ratingScale(halves)).toEqual({ min: 0, max: 5, step: 0.5 });
    expect(
      ratingScale({ question_type: 'number', min_value: '1', step_value: '2' }),
    ).toEqual({ min: 1, max: null, step: 2 });
  });

  it('scores a rating with no step of its own in whole points', () => {
    expect(ratingScale(rating)).toEqual({ min: 1, max: 5, step: 1 });
    // From the first whole number of its range to the last, as the backend
    // takes them.
    expect(
      ratingScale({
        question_type: 'rating',
        min_value: '0.5',
        max_value: '4.5',
        step_value: null,
      }),
    ).toEqual({ min: 1, max: 4, step: 1 });
    expect(ratingScale({ question_type: 'rating', min_value: null })).toEqual({
      min: null,
      max: null,
      step: 1,
    });
    // Only a rating: a number question with no step takes any number.
    expect(
      ratingScale({ question_type: 'number', min_value: '1', max_value: '5' }),
    ).toEqual({ min: 1, max: 5, step: null });
  });

  it('lists the scores of a scale with a step', () => {
    expect(ratingScores({ min: 0, max: 2, step: 0.5 })).toEqual([
      0, 0.5, 1, 1.5, 2,
    ]);
    expect(ratingScores({ min: 1, max: 5, step: null })).toBeNull();
    expect(ratingScores({ min: null, max: 5, step: 1 })).toBeNull();
  });

  it('refuses a score off the step, and none without one', () => {
    const scale = { min: 0, max: 5, step: 0.5 };
    expect(ratingStepError(4.5, scale)).toBeUndefined();
    expect(ratingStepError(4.3, scale)).toBe(
      'Must be a score in steps of 0.5.',
    );
    expect(
      ratingStepError(3.7, { min: 1, max: 5, step: null }),
    ).toBeUndefined();
  });

  it("holds an answer to the question's step", () => {
    const { result } = renderHook(() => useQuestionNumberValidator(halves));
    expect(result.current(3.5)).toBeUndefined();
    expect(result.current(3.7)).toBe('Must be a score in steps of 0.5.');
    expect(result.current(6)).toBe('Must be between 0 and 5.');
  });

  it('holds a rating with no step of its own to whole points', () => {
    const { result } = renderHook(() => useQuestionNumberValidator(rating));
    expect(result.current(4)).toBeUndefined();
    expect(result.current(3.5)).toBe('Must be a whole number.');
  });

  it('holds a number question to its step_value', () => {
    const { result } = renderHook(() =>
      useQuestionNumberValidator({
        question_type: 'number',
        min_value: '0',
        max_value: '10',
        step_value: '0.5000',
      }),
    );
    expect(result.current(4.5)).toBeUndefined();
    expect(result.current(4.3)).toBe('Must be a number in steps of 0.5.');
    // Without one any number in the range is taken.
    const { result: free } = renderHook(() =>
      useQuestionNumberValidator({
        question_type: 'number',
        min_value: '0',
        max_value: '10',
        step_value: null,
      }),
    );
    expect(free.current(4.3)).toBeUndefined();
  });
});

describe('a scale at the backend precision of four decimals', () => {
  it('lists eighths exactly', () => {
    expect(ratingScores({ min: 0, max: 1, step: 0.125 })).toEqual([
      0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1,
    ]);
    const eighths = { min: 0, max: 1, step: 0.125 };
    expect(ratingStepError(0.375, eighths)).toBeUndefined();
    expect(ratingStepError(0.38, eighths)).toBe(
      'Must be a score in steps of 0.125.',
    );
  });

  it('checks the smallest step there is', () => {
    const fine = { min: 0, max: 1, step: 0.0001 };
    expect(ratingStepError(0.0003, fine)).toBeUndefined();
    expect(ratingStepError(0.00015, fine)).toBe(
      'Must be a score in steps of 0.0001.',
    );
  });

  it('refuses a score a thousandth off the step', () => {
    expect(ratingStepError(4.501, { min: 0, max: 10, step: 0.5 })).toBe(
      'Must be a score in steps of 0.5.',
    );
    // Past the fourth decimal too: no step reaches it.
    expect(ratingStepError(4.50001, { min: 0, max: 10, step: 0.5 })).toBe(
      'Must be a score in steps of 0.5.',
    );
  });

  it('checks a step exactly, as the backend does in Decimal', () => {
    // Past 2^53 ten-thousandths: a float would lose the last digits.
    expect(
      ratingStepError(123456789012345, { min: 0, max: null, step: 1 }),
    ).toBeUndefined();
    expect(
      ratingStepError(123456789012345, { min: 0.5, max: null, step: 1 }),
    ).toBe('Must be a score in steps of 1.');
    // A fifth decimal on a large number.
    expect(
      ratingStepError(100000.00001, { min: 0, max: null, step: 0.5 }),
    ).toBe('Must be a score in steps of 0.5.');
    // Float noise is no step of 0.1.
    expect(ratingStepError(0.1 + 0.2, { min: 0, max: 1, step: 0.1 })).toBe(
      'Must be a score in steps of 0.1.',
    );
    expect(ratingStepError(0.3, { min: 0, max: 1, step: 0.1 })).toBeUndefined();
  });

  it('counts steps from a negative minimum', () => {
    expect(ratingScores({ min: -2, max: 2, step: 1 })).toEqual([
      -2, -1, 0, 1, 2,
    ]);
    const scale = { min: -1.5, max: 1.5, step: 0.5 };
    expect(ratingScores(scale)).toEqual([-1.5, -1, -0.5, 0, 0.5, 1, 1.5]);
    expect(ratingStepError(-0.5, scale)).toBeUndefined();
    expect(ratingStepError(-0.3, scale)).toBe(
      'Must be a score in steps of 0.5.',
    );
    expect(ratingStepError(-1, { min: -2, max: 2, step: 1 })).toBeUndefined();
    expect(ratingStepError(-1.5, { min: -2, max: 2, step: 1 })).toBe(
      'Must be a whole number.',
    );
    // Counted from the minimum itself, not its distance from 0.
    const quarter = { min: -0.25, max: 1.75, step: 1 };
    expect(ratingScores(quarter)).toEqual([-0.25, 0.75, 1.75]);
    expect(ratingStepError(0.75, quarter)).toBeUndefined();
    expect(ratingStepError(0.25, quarter)).toBe(
      'Must be a score in steps of 1.',
    );
  });

  it('lists no scores of a range without one', () => {
    // 0.2 to 0.8 in whole points holds none.
    expect(
      ratingScores(
        ratingScale({
          question_type: 'rating',
          min_value: '0.2',
          max_value: '0.8',
        }),
      ),
    ).toBeNull();
    // Nor more than any field could show.
    expect(ratingScores({ min: 0, max: 1000, step: 0.0001 })).toBeNull();
  });
});

const renderRating = (
  question,
  initialValues = {},
  field: Record<string, unknown> = {},
) => {
  const onSubmit = vi.fn();
  const view = render(
    <Form onSubmit={onSubmit} initialValues={initialValues}>
      {({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <Field
            name="score"
            component={RatingField as any}
            question={question}
            {...field}
          />
          <button type="submit">Save</button>
        </form>
      )}
    </Form>,
  );
  return { ...view, onSubmit };
};

const scoreLabels = () =>
  screen.getAllByRole('radio').map((radio) => radio.textContent);

describe('RatingField', () => {
  it('draws whole points from 1 to 5', () => {
    renderRating(rating);
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(scoreLabels()).toEqual(['1', '2', '3', '4', '5']);
    expect(screen.queryByRole('spinbutton')).toBeNull();
  });

  it('draws 0 to 5 in half points', () => {
    renderRating(halves);
    expect(scoreLabels()).toEqual([
      '0',
      '0.5',
      '1',
      '1.5',
      '2',
      '2.5',
      '3',
      '3.5',
      '4',
      '4.5',
      '5',
    ]);
  });

  it("draws a scale of the question's own", () => {
    renderRating({
      question_type: 'rating',
      min_value: '2',
      max_value: '4',
      step_value: '0.25',
    });
    expect(scoreLabels()).toEqual([
      '2',
      '2.25',
      '2.5',
      '2.75',
      '3',
      '3.25',
      '3.5',
      '3.75',
      '4',
    ]);
  });

  it('is named after the question, for a screen reader', () => {
    renderRating(halves);
    expect(
      screen.getByRole('radiogroup', { name: 'Overall score' }),
    ).toBeInTheDocument();
  });

  it('shows the saved score as checked', () => {
    renderRating(halves, { score: 3.5 });
    expect(screen.getByRole('radio', { name: '3.5' })).toBeChecked();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
  });

  it('saves the score picked as a number', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderRating(halves);
    await user.click(screen.getByRole('radio', { name: '4.5' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({ score: 4.5 });
  });

  it('moves to the next score with the arrow keys', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderRating(rating, { score: 3 });
    await user.tab();
    expect(screen.getByRole('radio', { name: '3' })).toHaveFocus();
    // Radix checks on focus only while the arrow is held (see
    // SegmentedControl.test).
    await user.keyboard('{ArrowRight>}');
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: '4' })).toBeChecked(),
    );
    await user.keyboard('{/ArrowRight}');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({ score: 4 });
  });

  it('shows a score off the scale as it is, unrounded', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderRating(halves, { score: 4.3 });
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    expect(screen.getByTestId('rating-off-scale')).toHaveTextContent(
      'Score given: 4.3',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({ score: 4.3 });
  });

  it('says nothing more of a score on the scale', () => {
    renderRating(halves, { score: 4.5 });
    expect(screen.queryByTestId('rating-off-scale')).toBeNull();
  });

  it('is a number box on a scale with no range', () => {
    renderRating({ question_type: 'rating', min_value: null }, { score: 4 });
    expect(screen.getByRole('spinbutton')).toHaveValue(4);
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('is a number box held to the step when the scores do not fit a row', () => {
    renderRating(
      { ...halves, max_value: '10.00' },
      // An off-step score from older data is kept in the box as it is.
      { score: 7.3 },
    );
    expect(screen.queryByRole('radiogroup')).toBeNull();
    const box = screen.getByRole('spinbutton');
    expect(box).toHaveValue(7.3);
    expect(box).toHaveAttribute('step', '0.5');
    expect(box).toHaveAttribute('min', '0');
    expect(box).toHaveAttribute('max', '10');
  });

  it.each([4.501, 4.50001])(
    'shows a score off the step by %s as off the scale',
    (score) => {
      renderRating(halves, { score });
      expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
      expect(screen.getByTestId('rating-off-scale')).toHaveTextContent(
        `Score given: ${score}`,
      );
    },
  );

  it('is a number box on a range with no score in it', () => {
    renderRating({
      question_type: 'rating',
      min_value: '0.2',
      max_value: '0.8',
    });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
  });

  it('marks the score given in the brand fill', () => {
    renderRating(halves, { score: 3.5 });
    const given = screen.getByRole('radio', { name: '3.5' });
    expect(given).toHaveAttribute('data-state', 'checked');
    expect(given.className).toContain('data-[state=checked]:bg-brand-solid');
    expect(given.className).toContain('data-[state=checked]:font-semibold');
    // Not the neutral pressed grey, which reads as hardly selected.
    expect(given.className).not.toContain(
      'data-[state=checked]:bg-[var(--btn-tertiary-bg-pressed)]',
    );
  });

  it('keeps the score given marked on a read-only form', () => {
    renderRating(halves, { score: 3.5 }, { disabled: true });
    const given = screen.getByRole('radio', { name: '3.5' });
    expect(given).toBeDisabled();
    expect(given).toHaveAttribute('data-state', 'checked');
    for (const name of [
      'disabled:data-[state=checked]:bg-brand-subtle',
      'disabled:data-[state=checked]:text-brand',
      'disabled:data-[state=checked]:shadow-[inset_0_0_0_1px_var(--text-brand)]',
    ]) {
      expect(given.className).toContain(name);
    }
    expect(RATING_SEGMENT_CLASS_NAME).toContain(
      'disabled:data-[state=checked]:bg-brand-subtle',
    );
  });

  it('clears an optional score: no answer is saved', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderRating(
      { ...halves, required: false },
      { score: 3.5 },
    );
    await user.click(screen.getByRole('button', { name: 'Clear score' }));
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Clear score' })).toBeNull();
    // The button is gone: focus stays in the field, not on the page.
    expect(screen.getAllByRole('radio')[0]).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0].score ?? null).toBeNull();
  });

  it('offers no clearing of a required, unanswered or read-only score', () => {
    const { unmount } = renderRating(
      { ...halves, required: true },
      { score: 3.5 },
    );
    expect(screen.queryByRole('button', { name: 'Clear score' })).toBeNull();
    unmount();
    const second = renderRating({ ...halves, required: false });
    expect(screen.queryByRole('button', { name: 'Clear score' })).toBeNull();
    second.unmount();
    renderRating(
      { ...halves, required: false },
      { score: 3.5 },
      { disabled: true },
    );
    expect(screen.queryByRole('button', { name: 'Clear score' })).toBeNull();
  });

  it('says which score its clear button clears', () => {
    render(
      <Form onSubmit={() => undefined} initialValues={{ score: 3.5 }}>
        {() => (
          <FormGroup label="Excellence">
            <Field
              name="score"
              component={RatingField as any}
              question={{ ...halves, required: false }}
            />
          </FormGroup>
        )}
      </Form>,
    );
    expect(
      screen.getByRole('button', { name: 'Clear score' }),
    ).toHaveAccessibleDescription('Excellence');
  });

  it("is named by the field's label, and says it is required", () => {
    render(
      <Form onSubmit={() => undefined}>
        {() => (
          <FormGroup label="Excellence" required>
            <Field
              name="score"
              component={RatingField as any}
              question={{ ...halves, required: true }}
            />
          </FormGroup>
        )}
      </Form>,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-labelledby');
    expect(group).not.toHaveAttribute('aria-label');
    expect(group).toHaveAccessibleName(/^Excellence/);
    expect(group).toHaveAttribute('aria-required', 'true');
  });

  it('is described by its error and the score given off the scale', () => {
    render(
      <Form onSubmit={() => undefined} initialValues={{ score: 4.3 }}>
        {() => (
          <AnswerErrorIdContext.Provider value={answerErrorId('score')}>
            <Field
              name="score"
              component={RatingField as any}
              question={halves}
              validate={() => 'Must be a score in steps of 0.5.'}
            />
            <div id={answerErrorId('score')}>
              Must be a score in steps of 0.5.
            </div>
          </AnswerErrorIdContext.Provider>
        )}
      </Form>,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAccessibleDescription(
      'Must be a score in steps of 0.5. Score given: 4.3',
    );
  });

  it('points at no error where nothing renders one', () => {
    render(
      <Form onSubmit={() => undefined} initialValues={{ score: 4.5 }}>
        {() => (
          <Field
            name="score"
            component={RatingField as any}
            question={halves}
            validate={() => 'Refused.'}
          />
        )}
      </Form>,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).not.toHaveAttribute('aria-describedby');
  });

  it("is invalid with the server's refusal of the score saved", async () => {
    const user = userEvent.setup();
    render(
      <Form
        onSubmit={() => ({ score: 'Refused by the server.' })}
        initialValues={{ score: 4.5 }}
      >
        {({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <AnswerErrorIdContext.Provider value={answerErrorId('score')}>
              <Field
                name="score"
                component={RatingField as any}
                question={halves}
              />
              <div id={answerErrorId('score')}>Refused by the server.</div>
            </AnswerErrorIdContext.Provider>
            <button type="submit">Save</button>
          </form>
        )}
      </Form>,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).not.toHaveAttribute('aria-invalid');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(group).toHaveAttribute('aria-invalid', 'true'));
    expect(group).toHaveAccessibleDescription('Refused by the server.');
    // A new score is no longer the one refused.
    await user.click(screen.getByRole('radio', { name: '4' }));
    expect(group).not.toHaveAttribute('aria-invalid');
  });

  it('is not invalid with a score on the scale', () => {
    renderRating(halves, { score: 4.5 });
    const group = screen.getByRole('radiogroup');
    expect(group).not.toHaveAttribute('aria-invalid');
    expect(group).not.toHaveAttribute('aria-describedby');
  });
});
