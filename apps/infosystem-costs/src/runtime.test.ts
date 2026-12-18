import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useCurrentUser } from 'waldur-shell';

import {
  isCostEstimationVisible,
  isDisasterRecoveryVisible,
  loadRuntime,
  useUserFeatures,
} from './runtime';

vi.mock('waldur-runtime-config', () => ({ fetchRuntimeConfig: vi.fn() }));

vi.mock('waldur-shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-shell')>()),
  useCurrentUser: vi.fn(),
}));

const deployment = (infosystem: Record<string, boolean>) =>
  vi.mocked(fetchRuntimeConfig).mockResolvedValue({
    FEATURES: { infosystem },
  } as any);

const signedIn = (features?: Record<string, Record<string, boolean>>) => {
  vi.mocked(useCurrentUser).mockReturnValue(
    features === undefined ? null : ({ features } as any),
  );
  renderHook(() => useUserFeatures());
};

describe('the feature flags of the costs app', () => {
  beforeEach(() => vi.clearAllMocks());

  it('follows a feature rule that turns the cost estimation on for the user', async () => {
    deployment({ enabled: false, cost_estimation: false });
    await loadRuntime();
    signedIn({ infosystem: { enabled: true, cost_estimation: true } });

    expect(isCostEstimationVisible()).toBe(true);
    // A module the rule leaves alone stays as the deployment has it.
    expect(isDisasterRecoveryVisible()).toBe(false);
  });

  it('follows a feature rule that turns it off for the user', async () => {
    deployment({ enabled: true, cost_estimation: true });
    await loadRuntime();
    signedIn({ infosystem: { cost_estimation: false } });

    expect(isCostEstimationVisible()).toBe(false);
  });

  it('uses the deployment flags until the user is known', async () => {
    deployment({ enabled: true, cost_estimation: true });
    await loadRuntime();
    signedIn(undefined);

    expect(isCostEstimationVisible()).toBe(true);
  });
});
