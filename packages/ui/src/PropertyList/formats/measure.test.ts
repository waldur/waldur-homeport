import { describe, expect, it } from 'vitest';

import {
  formatDurationText,
  formatDurationValue,
  formatFileSizeValue,
  formatPercentValue,
} from './measure';

describe('formatDurationText', () => {
  it.each([
    [0, 's', '0s'],
    [0.0004, 's', '<1ms'],
    [850, 'ms', '850ms'],
    [12.345, 's', '12.35s'],
    [725, 's', '12m 5s'],
    [3 * 86400 + 4 * 3600 + 59, 's', '3d 4h'],
    [86400 + 120, 's', '1d'],
  ] as const)('reads %s %s as %s', (value, unit, text) => {
    expect(formatDurationText(value, { unit })).toBe(text);
  });
});

describe('measure formats', () => {
  it('reads a size in the largest unit that fits', () => {
    expect(formatFileSizeValue(1536)?.text).toBe('1.5 KB');
    expect(formatFileSizeValue(2, { unit: 'GB' })?.text).toBe('2 GB');
  });

  it('shows a percentage, or a ratio as one', () => {
    expect(formatPercentValue('12.345')?.text).toBe('12.3%');
    expect(
      formatPercentValue(0.5, { ratio: true, fractionDigits: 0 })?.text,
    ).toBe('50%');
  });

  it('reads a duration', () => {
    expect(formatDurationValue(725)?.text).toBe('12m 5s');
  });

  it('shows nothing for a missing number', () => {
    expect(formatFileSizeValue(null)).toBeNull();
    expect(formatDurationValue('')).toBeNull();
    expect(formatPercentValue('abc')).toBeNull();
  });
});
