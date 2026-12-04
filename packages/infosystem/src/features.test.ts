import { describe, expect, it } from 'vitest';

import {
  isCostEstimationOn,
  isDisasterRecoveryOn,
  isResilienceOn,
} from './features';

describe('infosystem modules', () => {
  const on = {
    infosystem: {
      enabled: true,
      cost_estimation: true,
      resilience: true,
      disaster_recovery: true,
    },
  };

  it('are on only while the infosystems themselves are', () => {
    expect(isResilienceOn(on)).toBe(true);
    expect(isDisasterRecoveryOn(on)).toBe(true);
    const off = { infosystem: { ...on.infosystem, enabled: false } };
    expect(isResilienceOn(off)).toBe(false);
    expect(isDisasterRecoveryOn(off)).toBe(false);
    expect(isCostEstimationOn(undefined)).toBe(false);
  });

  it('hide the cost estimation while prices are concealed', () => {
    expect(isCostEstimationOn(on)).toBe(true);
    expect(
      isCostEstimationOn({ ...on, marketplace: { conceal_prices: true } }),
    ).toBe(false);
  });
});
