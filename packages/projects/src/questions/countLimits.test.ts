import { describe, expect, it } from 'vitest';

import {
  isYesNoOptions,
  minNotAboveMax,
  minSelectionsWithinOptions,
  positiveCount,
  toCountLimit,
} from './countLimits';

describe('count limits of a question', () => {
  it('refuses a minimum above the maximum, as the server does', () => {
    const validate = minNotAboveMax('max_selections');
    expect(validate('3', { max_selections: '2' })).toBe(
      'The minimum cannot be greater than the maximum.',
    );
    expect(validate('2', { max_selections: '2' })).toBeUndefined();
    expect(validate('3', { max_selections: '' })).toBeUndefined();
  });

  it('refuses a minimum above the options there are', () => {
    expect(
      minSelectionsWithinOptions('3', { options: ['Red', 'Blue', ''] }),
    ).toBe('There are only 2 options to choose from.');
    expect(
      minSelectionsWithinOptions('2', { options: ['Red', 'Blue'] }),
    ).toBeUndefined();
  });

  it('takes a count of at least one, or none', () => {
    expect(positiveCount('0')).toBe('Enter a number of at least 1.');
    expect(positiveCount('1')).toBeUndefined();
    expect(positiveCount('')).toBeUndefined();
    expect(toCountLimit('')).toBeNull();
    expect(toCountLimit('4')).toBe(4);
  });

  it('tells Yes/No options apart', () => {
    expect(isYesNoOptions(['Yes', 'No'])).toBe(true);
    expect(isYesNoOptions([' no ', 'YES'])).toBe(true);
    expect(isYesNoOptions(['Yes', 'No', 'Maybe'])).toBe(false);
    expect(isYesNoOptions(['Yes', 'Partly'])).toBe(false);
  });
});
