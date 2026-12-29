import { describe, expect, it } from 'vitest';

import {
  greaterThanField,
  greaterThanOrEqualField,
  lessThanField,
  lessThanOrEqualField,
} from './fieldComparison';

describe('greaterThanField validator', () => {
  describe('returns error when source is not greater than target', () => {
    it('returns error when source equals target', () => {
      const allValues = { attributes: { min_value: 10, max_value: 10 } };
      const validator = greaterThanField('min_value', allValues, 'Minimum');
      expect(validator(10)).toBe('Must be greater than Minimum.');
    });

    it('returns error when source is less than target', () => {
      const allValues = { attributes: { min_value: 20, max_value: 10 } };
      const validator = greaterThanField('min_value', allValues, 'Minimum');
      expect(validator(10)).toBe('Must be greater than Minimum.');
    });

    it('uses target field name when label not provided', () => {
      const allValues = { attributes: { min_value: 10 } };
      const validator = greaterThanField('min_value', allValues);
      expect(validator(5)).toBe('Must be greater than min_value.');
    });
  });

  describe('returns undefined when source is greater than target', () => {
    it('passes when source is greater than target', () => {
      const allValues = { attributes: { min_value: 5, max_value: 10 } };
      const validator = greaterThanField('min_value', allValues, 'Minimum');
      expect(validator(10)).toBeUndefined();
    });
  });

  describe('handles edge cases correctly', () => {
    it('returns undefined when source value is undefined', () => {
      const allValues = { attributes: { min_value: 10 } };
      const validator = greaterThanField('min_value', allValues);
      expect(validator(undefined)).toBeUndefined();
    });

    it('returns undefined when source value is null', () => {
      const allValues = { attributes: { min_value: 10 } };
      const validator = greaterThanField('min_value', allValues);
      expect(validator(null)).toBeUndefined();
    });

    it('returns undefined when target value is undefined', () => {
      const allValues = { attributes: {} };
      const validator = greaterThanField('min_value', allValues);
      expect(validator(10)).toBeUndefined();
    });

    it('returns undefined when target value is null', () => {
      const allValues = { attributes: { min_value: null } };
      const validator = greaterThanField('min_value', allValues);
      expect(validator(10)).toBeUndefined();
    });

    it('returns undefined when attributes are missing', () => {
      const allValues = {};
      const validator = greaterThanField('min_value', allValues);
      expect(validator(10)).toBeUndefined();
    });

    it('returns undefined when allValues is undefined', () => {
      const validator = greaterThanField('min_value', undefined as any);
      expect(validator(10)).toBeUndefined();
    });

    it('works with zero values correctly', () => {
      const allValues = { attributes: { min_value: 0 } };
      const validator = greaterThanField('min_value', allValues, 'Minimum');
      // 0 is not greater than 0
      expect(validator(0)).toBe('Must be greater than Minimum.');
      // 1 is greater than 0
      expect(validator(1)).toBeUndefined();
    });

    it('works with negative values correctly', () => {
      const allValues = { attributes: { min_value: -5 } };
      const validator = greaterThanField('min_value', allValues, 'Minimum');
      // -3 > -5
      expect(validator(-3)).toBeUndefined();
      // -5 is not greater than -5
      expect(validator(-5)).toBe('Must be greater than Minimum.');
      // -10 < -5
      expect(validator(-10)).toBe('Must be greater than Minimum.');
    });
  });
});

describe('greaterThanOrEqualField validator', () => {
  const allValues = { attributes: { target: 10 } };
  const validator = greaterThanOrEqualField('target', allValues, 'Target');

  it('returns undefined when value is greater than target', () => {
    expect(validator(11)).toBeUndefined();
  });

  it('returns undefined when value is equal to target', () => {
    expect(validator(10)).toBeUndefined();
  });

  it('returns error when value is less than target', () => {
    expect(validator(9)).toBe('Must be greater than or equal to Target.');
  });
});

describe('lessThanField validator', () => {
  const allValues = { attributes: { target: 10 } };
  const validator = lessThanField('target', allValues, 'Target');

  it('returns undefined when value is less than target', () => {
    expect(validator(9)).toBeUndefined();
  });

  it('returns error when value is equal to target', () => {
    expect(validator(10)).toBe('Must be less than Target.');
  });

  it('returns error when value is greater than target', () => {
    expect(validator(11)).toBe('Must be less than Target.');
  });
});

describe('lessThanOrEqualField validator', () => {
  const allValues = { attributes: { target: 10 } };
  const validator = lessThanOrEqualField('target', allValues, 'Target');

  it('returns undefined when value is less than target', () => {
    expect(validator(9)).toBeUndefined();
  });

  it('returns undefined when value is equal to target', () => {
    expect(validator(10)).toBeUndefined();
  });

  it('returns error when value is greater than target', () => {
    expect(validator(11)).toBe('Must be less than or equal to Target.');
  });
});
