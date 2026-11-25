import { describe, expect, it } from 'vitest';

import { formatDuration, parseDuration } from './protection';

describe('DR objective durations', () => {
  it('reads the API form back as a number and a unit', () => {
    expect(parseDuration('30m')).toEqual({ amount: '30', unit: 'm' });
    expect(parseDuration('4h')).toEqual({ amount: '4', unit: 'h' });
    expect(parseDuration('2d')).toEqual({ amount: '2', unit: 'd' });
  });

  it('shows seconds in the largest unit that divides them', () => {
    expect(parseDuration('', 7200)).toEqual({ amount: '2', unit: 'h' });
    expect(parseDuration('5400')).toEqual({ amount: '90', unit: 'm' });
    expect(parseDuration('')).toBeNull();
  });

  it('writes a number and a unit as the API takes it, empty for none', () => {
    expect(formatDuration('12', 'h')).toBe('12h');
    expect(formatDuration(' ', 'd')).toBe('');
  });
});
