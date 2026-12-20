import { render, renderHook, screen } from '@testing-library/react';
import { Field, Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import {
  ratingScale,
  ratingScores,
  ratingStepError,
  useQuestionNumberValidator,
} from './questionTypes';
import { RatingField } from './RatingField';

const rating = { question_type: 'rating', min_value: '1', max_value: '5' };

describe('ratingScale', () => {
  it('reads the range the API returns, and no step yet', () => {
    expect(ratingScale(rating)).toEqual({ min: 1, max: 5, step: null });
    expect(ratingScale({ question_type: 'rating', min_value: null })).toEqual({
      min: null,
      max: null,
      step: null,
    });
  });

  it('lists the scores of a scale with a step', () => {
    expect(ratingScores({ min: 0, max: 2, step: 0.5 })).toEqual([
      0, 0.5, 1, 1.5, 2,
    ]);
    expect(ratingScores({ min: 1, max: 5, step: null })).toBeNull();
    expect(ratingScores({ min: null, max: 5, step: 1 })).toBeNull();
  });

  it('refuses a score off the step, and none without one', () => {
    const halves = { min: 0, max: 5, step: 0.5 };
    expect(ratingStepError(4.5, halves)).toBeUndefined();
    expect(ratingStepError(4.3, halves)).toBe(
      'Must be a score in steps of 0.5.',
    );
    expect(
      ratingStepError(3.7, { min: 1, max: 5, step: null }),
    ).toBeUndefined();
  });

  it('takes any number in the range while the API gives no step', () => {
    const { result } = renderHook(() => useQuestionNumberValidator(rating));
    expect(result.current(3.7)).toBeUndefined();
    expect(result.current(6)).toBe('Must be between 1 and 5.');
  });
});

describe('RatingField', () => {
  it('is a number box on a scale with no step', () => {
    render(
      <Form onSubmit={() => undefined} initialValues={{ score: 4 }}>
        {() => (
          <Field
            name="score"
            component={RatingField as any}
            question={rating}
          />
        )}
      </Form>,
    );
    expect(screen.getByRole('spinbutton')).toHaveValue(4);
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
