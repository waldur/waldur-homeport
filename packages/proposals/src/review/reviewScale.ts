import { translate } from 'waldur-i18n-runtime';

/** The scale a call's reviews are scored on: every score is a number from
 * `min` to `max` in steps of `step`. */
export interface ReviewScale {
  min: number;
  max: number;
  step: number;
}

/** What a call scores reviews on unless it sets its own. */
export const DEFAULT_REVIEW_SCALE: ReviewScale = { min: 1, max: 5, step: 1 };

/** Stars stand for scores up to this many; beyond it a number reads better. */
const MAX_STARS = 10;
/** A row of buttons holds this many scores; beyond it a number is typed. */
const MAX_SEGMENTS = 11;

const numberOr = (value: unknown, fallback: number) => {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** The scale a review is scored on, as the review tells it. */
export const reviewScaleOf = (
  review?: { score_scale?: Partial<ReviewScale> | null } | null,
): ReviewScale => {
  const scale = review?.score_scale;
  return {
    min: numberOr(scale?.min, DEFAULT_REVIEW_SCALE.min),
    max: numberOr(scale?.max, DEFAULT_REVIEW_SCALE.max),
    step: numberOr(scale?.step, DEFAULT_REVIEW_SCALE.step),
  };
};

/** The scale a call scores its reviews on. */
export const callReviewScale = (
  call?: {
    review_score_min?: number | string | null;
    review_score_max?: number | string | null;
    review_score_step?: number | string | null;
  } | null,
): ReviewScale => ({
  min: numberOr(call?.review_score_min, DEFAULT_REVIEW_SCALE.min),
  max: numberOr(call?.review_score_max, DEFAULT_REVIEW_SCALE.max),
  step: numberOr(call?.review_score_step, DEFAULT_REVIEW_SCALE.step),
});

// Scales have at most two decimals: counted in hundredths, sums stay exact.
const hundredths = (value: number) => Math.round(value * 100);

/** Every score of the scale, lowest first. */
export const scaleScores = (scale: ReviewScale): number[] => {
  const step = hundredths(scale.step);
  if (step <= 0) return [];
  const scores = [];
  for (
    let at = hundredths(scale.min);
    at <= hundredths(scale.max);
    at += step
  ) {
    scores.push(at / 100);
  }
  return scores;
};

/** Whether `value` is a score of the scale. */
export const isScaleScore = (value: number, scale: ReviewScale) =>
  value >= scale.min &&
  value <= scale.max &&
  (hundredths(value) - hundredths(scale.min)) % hundredths(scale.step) === 0;

/**
 * Why `value` is not a score of the scale, in the backend's words; undefined
 * when it is one.
 */
export const scoreRefusal = (value: number, scale: ReviewScale) => {
  if (isScaleScore(value, scale)) return undefined;
  return scale.step === 1 && Number.isInteger(scale.min)
    ? translate('A score is a whole number from {min} to {max}.', {
        min: formatScoreNumber(scale.min),
        max: formatScoreNumber(scale.max),
      })
    : translate('A score is a number from {min} to {max} in steps of {step}.', {
        min: formatScoreNumber(scale.min),
        max: formatScoreNumber(scale.max),
        step: formatScoreNumber(scale.step),
      });
};

/** Whether a score reads as stars: whole or half points, up to ten. */
export const showsAsStars = (scale: ReviewScale) =>
  (scale.step === 1 || scale.step === 0.5) &&
  Number.isInteger(scale.max) &&
  scale.max <= MAX_STARS &&
  scale.min >= 0;

/** Whether a score is picked with stars: whole points from one star. */
export const picksWithStars = (scale: ReviewScale) =>
  showsAsStars(scale) && scale.step === 1 && scale.min === 1;

/** Whether a score is picked from a row of buttons rather than typed. */
export const picksFromSegments = (scale: ReviewScale) =>
  scaleScores(scale).length <= MAX_SEGMENTS;

/** A score as people write it: 4, 2.5. */
export const formatScoreNumber = (value: number | string) =>
  String(Number(Number(value).toFixed(2)));

/** A score next to the top of its scale: 4/5, 2.5/5. */
export const formatScore = (value: number | string, scale: ReviewScale) =>
  `${formatScoreNumber(value)}/${formatScoreNumber(scale.max)}`;

/** What a review tells of its overall score. */
export interface ScoredReview {
  summary_score?: number | string | null;
  summary_score_max?: number | null;
  score_scale?: Partial<ReviewScale> | null;
  score_aggregation?: string | null;
}

/** Whether the review's overall score is the sum of its criteria. */
export const isSummedReview = (review?: ScoredReview | null) =>
  review?.score_aggregation === 'sum';

/**
 * The scale a review's overall score is read on. A sum goes up to its own
 * maximum, not the scale's, and in steps too fine for stars.
 */
export const overallScaleOf = (review?: ScoredReview | null): ReviewScale => {
  const scale = reviewScaleOf(review);
  return isSummedReview(review)
    ? {
        min: scale.min,
        max: numberOr(review?.summary_score_max, scale.max),
        step: 0.01,
      }
    : scale;
};

/** The scale in words: "1 to 5", "0 to 5 in steps of 0.5". */
export const describeScale = (scale: ReviewScale) =>
  scale.step === 1
    ? translate('{min} to {max}', {
        min: formatScoreNumber(scale.min),
        max: formatScoreNumber(scale.max),
      })
    : translate('{min} to {max} in steps of {step}', {
        min: formatScoreNumber(scale.min),
        max: formatScoreNumber(scale.max),
        step: formatScoreNumber(scale.step),
      });

/**
 * The score of the scale nearest `value`, half a step rounded up, as the
 * backend derives a review's overall score from its criteria.
 */
export const nearestScore = (value: number, scale: ReviewScale) => {
  const steps = (value - scale.min) / scale.step;
  const last = Math.round((scale.max - scale.min) / scale.step);
  // The epsilon keeps a value exactly half way, such as 3.5, from rounding
  // down on a binary fraction just below it.
  const position = Math.min(Math.max(Math.floor(steps + 0.5 + 1e-9), 0), last);
  return (hundredths(scale.min) + position * hundredths(scale.step)) / 100;
};
