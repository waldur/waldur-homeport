import { describe, expect, it } from 'vitest';

import { callFilterParam, offeringTeamLink } from './providerCalls';

describe('offeringTeamLink', () => {
  it('opens the offering on its Team tab', () => {
    expect(offeringTeamLink('provider-1', 'offering-1')).toEqual({
      state: 'marketplace-offering-details',
      params: {
        uuid: 'provider-1',
        offering_uuid: 'offering-1',
        tab: 'permissions',
      },
    });
  });
});

describe('callFilterParam', () => {
  it('carries a call into the Demand page filter', () => {
    expect(callFilterParam('c1', 'Extreme Scale')).toBe('c1::Extreme Scale');
  });
});
