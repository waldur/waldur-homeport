import { describe, expect, it } from 'vitest';

import { formatMeanScore } from './format';

describe('formatMeanScore', () => {
  it('writes the mean in points where the reviews share a scale', () => {
    expect(formatMeanScore({ mean_score: 4.36, mean_score_percent: 84 })).toBe(
      '4.36',
    );
  });

  it('writes the place on the scale where the scales differ', () => {
    expect(
      formatMeanScore({ mean_score: null, mean_score_percent: 62.5 }),
    ).toBe('62.5% of scale');
  });

  it('is empty without scored reviews', () => {
    expect(
      formatMeanScore({ mean_score: null, mean_score_percent: null }),
    ).toBe('');
  });
});
