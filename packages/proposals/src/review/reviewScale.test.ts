import { describe, expect, it } from 'vitest';

import {
  callReviewScale,
  describeScale,
  formatScore,
  isScaleScore,
  nearestScore,
  overallScaleOf,
  picksFromSegments,
  picksWithStars,
  reviewScaleOf,
  scaleScores,
  scoreRefusal,
  showsAsStars,
} from './reviewScale';

const halves = { min: 0, max: 5, step: 0.5 };

describe('reviewScale', () => {
  it('reads the scale from a review or a call, 1 to 5 without one', () => {
    expect(reviewScaleOf({ score_scale: halves })).toEqual(halves);
    expect(reviewScaleOf({})).toEqual({ min: 1, max: 5, step: 1 });
    expect(
      callReviewScale({
        review_score_min: '0.00',
        review_score_max: 10,
        review_score_step: 1,
      }),
    ).toEqual({ min: 0, max: 10, step: 1 });
  });

  it('lists the scores of the scale', () => {
    expect(scaleScores({ min: 1, max: 5, step: 1 })).toEqual([1, 2, 3, 4, 5]);
    expect(scaleScores(halves)).toHaveLength(11);
    expect(scaleScores({ min: 0, max: 1, step: 0.1 })).toEqual([
      0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1,
    ]);
  });

  it('tells a score of the scale', () => {
    expect(isScaleScore(2.5, halves)).toBe(true);
    expect(isScaleScore(2.25, halves)).toBe(false);
    expect(isScaleScore(5.5, halves)).toBe(false);
  });

  it('says why a value is not a score, as the backend does', () => {
    expect(scoreRefusal(2.5, halves)).toBeUndefined();
    expect(scoreRefusal(2.25, halves)).toBe(
      'A score is a number from 0 to 5 in steps of 0.5.',
    );
    expect(scoreRefusal(0, { min: 1, max: 5, step: 1 })).toBe(
      'A score is a whole number from 1 to 5.',
    );
  });

  it('picks with stars only on whole points from one', () => {
    expect(picksWithStars({ min: 1, max: 5, step: 1 })).toBe(true);
    expect(picksWithStars(halves)).toBe(false);
    expect(showsAsStars(halves)).toBe(true);
    expect(showsAsStars({ min: 0, max: 100, step: 1 })).toBe(false);
    expect(picksFromSegments(halves)).toBe(true);
    expect(picksFromSegments({ min: 0, max: 100, step: 1 })).toBe(false);
  });

  it('writes scores and scales as people do', () => {
    expect(formatScore(4, { min: 1, max: 5, step: 1 })).toBe('4/5');
    expect(formatScore('2.50', halves)).toBe('2.5/5');
    expect(describeScale({ min: 1, max: 5, step: 1 })).toBe('1 to 5');
    expect(describeScale(halves)).toBe('0 to 5 in steps of 0.5');
  });

  it('rounds half a step up', () => {
    expect(nearestScore(3.5, { min: 1, max: 5, step: 1 })).toBe(4);
    expect(nearestScore(1.75, halves)).toBe(2);
    expect(nearestScore(1.7, halves)).toBe(1.5);
  });

  it('reads a summed score against its own maximum, as a number', () => {
    const review = {
      score_scale: { min: 1, max: 5, step: 1 },
      summary_score_max: 15,
    };
    const summed = overallScaleOf({ ...review, score_aggregation: 'sum' });
    expect(formatScore(12, summed)).toBe('12/15');
    expect(showsAsStars({ ...summed, max: 10 })).toBe(false);
    expect(overallScaleOf({ ...review, score_aggregation: 'mean' })).toEqual(
      review.score_scale,
    );
  });
});
