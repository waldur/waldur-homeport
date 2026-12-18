import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useCurrentUser } from 'waldur-shell';

import {
  isDisasterRecoveryVisible,
  isInfosystemsVisible,
  isResilienceVisible,
  loadSession,
  useUserFeatures,
} from './session';

vi.mock('waldur-runtime-config', () => ({ fetchRuntimeConfig: vi.fn() }));

vi.mock('waldur-api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-api-client')>()),
  getAllPages: vi.fn().mockResolvedValue([]),
}));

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

describe('the feature flags of the resilience app', () => {
  beforeEach(() => vi.clearAllMocks());

  it('follows a feature rule that turns the infosystems on for the user', async () => {
    deployment({ enabled: false, resilience: false, disaster_recovery: false });
    await loadSession();
    signedIn({ infosystem: { enabled: true, resilience: true } });

    expect(isInfosystemsVisible()).toBe(true);
    expect(isResilienceVisible()).toBe(true);
    // A module the rule leaves alone stays as the deployment has it.
    expect(isDisasterRecoveryVisible()).toBe(false);
  });

  it('hides the start page while the infosystems are off for the user', async () => {
    deployment({ enabled: true, resilience: true });
    await loadSession();
    signedIn({ infosystem: { enabled: false } });

    expect(isInfosystemsVisible()).toBe(false);
    expect(isResilienceVisible()).toBe(false);
  });
});
