import { describe, expect, it } from 'vitest';

import {
  formatInfosystemNames,
  formatUsedBy,
  getBrokenReferencesWarning,
} from './references';

const refs = (...names: string[]) =>
  names.map((name, index) => ({ uuid: `u${index}`, name }));

describe('shared component wording', () => {
  it('names the infosystems, then counts those not shown', () => {
    expect(formatInfosystemNames(refs('A', 'B'))).toBe('A and B');
    expect(formatInfosystemNames(refs('A'), 2)).toBe('A and 2 more');
    expect(formatInfosystemNames([], 1)).toBe('1 other infosystem');
    expect(formatInfosystemNames([], 0)).toBe('');
  });

  it('warns which infosystems a delete leaves with broken references', () => {
    expect(getBrokenReferencesWarning(refs('A', 'B'))).toBe(
      'A and B use it; their references will be broken.',
    );
    expect(getBrokenReferencesWarning(refs('A'))).toBe(
      'A uses it; its reference will be broken.',
    );
    expect(getBrokenReferencesWarning([], 3, 'infosystem')).toBe(
      '3 other infosystems use components of it; those references will be broken.',
    );
    expect(getBrokenReferencesWarning([], 0)).toBeNull();
  });

  it('says who uses a component, or nothing', () => {
    expect(formatUsedBy(refs('Analytics'))).toBe('Used by Analytics');
    expect(formatUsedBy([])).toBeNull();
  });
});
