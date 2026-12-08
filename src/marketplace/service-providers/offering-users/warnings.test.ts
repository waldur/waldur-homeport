import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_WARNING_CODES,
  ACCOUNT_WARNINGS,
  ATTENTION_WARNING_CODES,
  MISSING_KINDS,
  OFFERING_WARNINGS,
  RESOURCE_WARNINGS,
} from './warnings';

describe('offering user warning vocabulary', () => {
  it.each([
    ['account', ACCOUNT_WARNINGS],
    ['offering', OFFERING_WARNINGS],
    ['resource', RESOURCE_WARNINGS],
    ['missing', MISSING_KINDS],
  ])('describes every %s code with a label and help', (_, mapping) => {
    for (const description of Object.values(mapping)) {
      expect(description.label()).toBeTruthy();
      expect(description.help()).toBeTruthy();
    }
  });

  it('lists every account code', () => {
    expect([...ACCOUNT_WARNING_CODES].sort()).toEqual(
      Object.keys(ACCOUNT_WARNINGS).sort(),
    );
  });

  it('leaves deliberate states out of what needs attention', () => {
    expect(ATTENTION_WARNING_CODES).not.toContain('restricted');
    expect(ATTENTION_WARNING_CODES).not.toContain('not_provider_backed');
    expect(ATTENTION_WARNING_CODES).toContain('no_username');
    expect(ATTENTION_WARNING_CODES).toContain('stuck_creating');
  });

  it('describes offering warnings with their count', () => {
    expect(OFFERING_WARNINGS.usernames_not_generated.describe(3)).toContain(
      '3',
    );
  });
});
