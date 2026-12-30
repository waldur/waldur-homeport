import { describe, expect, it } from 'vitest';

import { grantReasonPayload } from './grantReason';

describe('grantReasonPayload', () => {
  it('sends a trimmed reason', () => {
    expect(grantReasonPayload('  Contract A-1 ')).toEqual({
      reason: 'Contract A-1',
    });
  });

  it('leaves out an empty or blank reason', () => {
    expect(grantReasonPayload(undefined)).toEqual({});
    expect(grantReasonPayload('   ')).toEqual({});
  });
});
