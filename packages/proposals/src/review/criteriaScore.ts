import { translate } from 'waldur-i18n-runtime';

import { DEFAULT_REVIEW_SCALE, nearestScore, ReviewScale } from './reviewScale';

/** A criterion of a review step, as far as scoring goes. */
export interface WeightedCriterion {
  name: string;
  /** Relative to the step's other criteria; 1 when not given. */
  weight?: number | string | null;
}

const weightOf = (criterion: WeightedCriterion) => {
  const weight = Number(criterion.weight);
  return Number.isFinite(weight) && weight > 0 ? weight : 1;
};

/** Whether the criteria weigh differently, so that their shares tell. */
export const hasUnequalWeights = (criteria: WeightedCriterion[]) =>
  new Set(criteria.map(weightOf)).size > 1;

/** The criterion's share of the overall score, in whole percent. */
export const criterionShare = (
  criterion: WeightedCriterion,
  criteria: WeightedCriterion[],
) => {
  const total = criteria.reduce((sum, c) => sum + weightOf(c), 0);
  return total ? Math.round((100 * weightOf(criterion)) / total) : 0;
};

/** The criterion's name, with its share when the criteria weigh differently. */
export const criterionLabel = (
  criterion: WeightedCriterion,
  criteria: WeightedCriterion[],
) =>
  hasUnequalWeights(criteria)
    ? translate('{name} ({share}%)', {
        name: criterion.name,
        share: criterionShare(criterion, criteria),
      })
    : criterion.name;

/**
 * The overall score of a review: its criteria's scores averaged by weight and
 * rounded half up to the nearest score of the scale, as the backend derives
 * the summary score. Unscored criteria are left out; null until one is scored.
 */
export const weightedOverall = <C extends WeightedCriterion>(
  criteria: C[],
  scoreOf: (criterion: C) => number | null | undefined,
  scale: ReviewScale = DEFAULT_REVIEW_SCALE,
): number | null => {
  let total = 0;
  let totalWeight = 0;
  for (const criterion of criteria) {
    const score = scoreOf(criterion);
    if (score === null || score === undefined) continue;
    total += weightOf(criterion) * score;
    totalWeight += weightOf(criterion);
  }
  if (!totalWeight) return null;
  return nearestScore(total / totalWeight, scale);
};

/**
 * The score of a review on a call that sums its criteria: the number of
 * criteria times their weighted average, to two decimals and not rounded to
 * the scale, as the backend derives it. Its maximum is `summedMax`. Unscored
 * criteria are left out; null until one is scored.
 */
export const weightedSum = <C extends WeightedCriterion>(
  criteria: C[],
  scoreOf: (criterion: C) => number | null | undefined,
): number | null => {
  const totalWeight = criteria.reduce((sum, c) => sum + weightOf(c), 0);
  let total = 0;
  let scored = false;
  for (const criterion of criteria) {
    const score = scoreOf(criterion);
    if (score === null || score === undefined) continue;
    scored = true;
    total += weightOf(criterion) * score;
  }
  if (!scored) return null;
  const sum = (criteria.length * total) / totalWeight;
  // The epsilon keeps half a hundredth from rounding down on a binary
  // fraction just below it.
  return Math.floor(sum * 100 + 0.5 + 1e-9) / 100;
};

/** The highest sum the criteria can reach on the scale. */
export const summedMax = (criteria: unknown[], scale: ReviewScale) =>
  Math.max(criteria.length, 1) * scale.max;
