import { describe, expect, it } from 'vitest';

import { getUsagePercent, getUsageVariant } from './quotaUsage';

describe('getUsagePercent', () => {
  it.each([
    [168.19, 256, 66],
    [99.4, 100, 99],
    [99.6, 100, 99],
    [100, 100, 100],
    [100.4, 100, 100],
    [150, 100, 150],
    [5, Infinity, 0],
  ])('%s of %s is %s%%', (usage, limit, expected) => {
    expect(getUsagePercent(usage, limit)).toBe(expected);
  });
});

describe('getUsageVariant', () => {
  it.each([
    [0, 'primary'],
    [66, 'primary'],
    [79, 'primary'],
    [80, 'warning'],
    [99, 'warning'],
    [100, 'danger'],
    [150, 'danger'],
    [NaN, 'primary'],
  ])('%s%% is %s', (percent, expected) => {
    expect(getUsageVariant(percent)).toBe(expected);
  });
});
