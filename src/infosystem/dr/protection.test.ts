import { afterEach, describe, expect, it } from 'vitest';

import { LanguageUtilsService } from 'waldur-i18n-runtime';

import { formatDuration, formatObjective, parseDuration } from './protection';

describe('DR objective durations', () => {
  it('reads the API form back as a number and a unit', () => {
    expect(parseDuration('30m')).toEqual({ amount: '30', unit: 'm' });
    expect(parseDuration('4h')).toEqual({ amount: '4', unit: 'h' });
    expect(parseDuration('2d')).toEqual({ amount: '2', unit: 'd' });
    // The API writes what divides no minute in seconds.
    expect(parseDuration('90s')).toEqual({ amount: '90', unit: 's' });
    expect(parseDuration('', 45)).toEqual({ amount: '45', unit: 's' });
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

describe('formatObjective', () => {
  afterEach(() => {
    LanguageUtilsService.currentLanguage = undefined;
  });

  it('shows an objective in words, in the UI language', () => {
    LanguageUtilsService.currentLanguage = { code: 'en', label: 'English' };
    expect(formatObjective('1d')).toBe('1 day');
    expect(formatObjective('8h')).toBe('8 hours');
    expect(formatObjective('30m')).toBe('30 minutes');
    LanguageUtilsService.currentLanguage = { code: 'de', label: 'Deutsch' };
    expect(formatObjective('1d')).toBe('1 Tag');
    expect(formatObjective('8h')).toBe('8 Stunden');
  });

  it('leaves what is not a duration as it is', () => {
    expect(formatObjective('')).toBe('');
    expect(formatObjective(null)).toBeNull();
    expect(formatObjective('weekly')).toBe('weekly');
  });
});
