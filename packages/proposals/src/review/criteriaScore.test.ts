import { describe, expect, it } from 'vitest';

import {
  criterionLabel,
  criterionShare,
  hasUnequalWeights,
  summedMax,
  weightedOverall,
  weightedSum,
} from './criteriaScore';

const merit = { name: 'Merit', weight: 3 };
const impact = { name: 'Impact', weight: 1 };

describe('criteriaScore', () => {
  it('reads a missing or empty weight as 1', () => {
    expect(hasUnequalWeights([{ name: 'A' }, { name: 'B', weight: 1 }])).toBe(
      false,
    );
    expect(hasUnequalWeights([{ name: 'A', weight: '' }, merit])).toBe(true);
  });

  it('gives each criterion its share of the weight', () => {
    expect(criterionShare(merit, [merit, impact])).toBe(75);
    expect(criterionShare(impact, [merit, impact])).toBe(25);
  });

  it('names the share only when the criteria weigh differently', () => {
    expect(criterionLabel(merit, [merit, impact])).toBe('Merit (75%)');
    expect(criterionLabel({ name: 'Merit' }, [{ name: 'Merit' }])).toBe(
      'Merit',
    );
  });

  it('averages by weight and rounds half up, as the backend does', () => {
    const scores = { Merit: 5, Impact: 1 };
    expect(weightedOverall([merit, impact], (c) => scores[c.name])).toBe(4);
    // (3 * 4 + 2) / 4 = 3.5
    expect(
      weightedOverall(
        [merit, impact],
        (c) => ({ Merit: 4, Impact: 2 })[c.name],
      ),
    ).toBe(4);
  });

  it('leaves unscored criteria out, and is null until one is scored', () => {
    expect(
      weightedOverall([merit, impact], (c) => (c === impact ? 2 : null)),
    ).toBe(2);
    expect(weightedOverall([merit, impact], () => undefined)).toBeNull();
  });

  it('rounds to the nearest score of the scale, counting 0 as a score', () => {
    const halves = { min: 0, max: 5, step: 0.5 };
    // (3.5 + 0) / 2 = 1.75, half a step up to 2.
    expect(
      weightedOverall(
        [{ name: 'A' }, { name: 'B' }],
        (c) => ({ A: 3.5, B: 0 })[c.name],
        halves,
      ),
    ).toBe(2);
    // (3 * 4.5 + 1 * 2) / 4 = 3.875, to 4.
    expect(
      weightedOverall(
        [merit, impact],
        (c) => ({ Merit: 4.5, Impact: 2 })[c.name],
        halves,
      ),
    ).toBe(4);
  });

  it('sums criteria that weigh the same as they are', () => {
    const criteria = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
    expect(weightedSum(criteria, (c) => ({ A: 4, B: 3, C: 5 })[c.name])).toBe(
      12,
    );
    expect(summedMax(criteria, { min: 1, max: 5, step: 1 })).toBe(15);
  });

  it('sums by weight to two decimals, without rounding to the scale', () => {
    // 2 * (3 * 4 + 5) / 4 = 8.5
    expect(
      weightedSum([merit, impact], (c) => ({ Merit: 4, Impact: 5 })[c.name]),
    ).toBe(8.5);
    // 2 * (1 * 1 + 2 * 2) / 3 = 3.333...
    expect(
      weightedSum(
        [
          { name: 'A', weight: 1 },
          { name: 'B', weight: 2 },
        ],
        (c) => ({ A: 1, B: 2 })[c.name],
      ),
    ).toBe(3.33);
  });

  it('sums what is scored so far, and nothing before', () => {
    const criteria = [{ name: 'A' }, { name: 'B' }];
    expect(weightedSum(criteria, (c) => ({ A: 4 })[c.name])).toBe(4);
    expect(weightedSum(criteria, () => null)).toBeNull();
  });
});
