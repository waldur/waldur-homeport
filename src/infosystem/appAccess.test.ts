import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';

import { isCostsAppOffered, isResilienceAppOffered } from './appAccess';

const state = vi.hoisted(() => ({ user: undefined as any }));

vi.mock('@/store/store', () => ({
  default: { getState: () => ({ workspace: { user: state.user } }) },
}));

const regularUser = (extra = {}) => ({
  is_staff: false,
  is_support: false,
  ...extra,
});

describe('infosystem micro-app access', () => {
  const features = ENV.FEATURES;

  beforeEach(() => {
    ENV.FEATURES = { user: { show_micro_apps: false } } as any;
  });

  afterEach(() => {
    ENV.FEATURES = features;
    state.user = undefined;
  });

  it('is off without a signed-in user', () => {
    expect(isCostsAppOffered()).toBe(false);
  });

  it('is off by default: no setting and user.show_micro_apps off', () => {
    state.user = regularUser();
    expect(isCostsAppOffered()).toBe(false);
    expect(isResilienceAppOffered()).toBe(false);
  });

  it('follows user.show_micro_apps for an app without a setting', () => {
    ENV.FEATURES = { user: { show_micro_apps: true } } as any;
    state.user = regularUser();
    expect(isCostsAppOffered()).toBe(true);
  });

  it('follows a feature rule that turns user.show_micro_apps on for the user', () => {
    state.user = regularUser({ features: { user: { show_micro_apps: true } } });
    expect(isResilienceAppOffered()).toBe(true);
  });

  it("follows the operator's setting for each app", () => {
    ENV.FEATURES = { user: { show_micro_apps: true } } as any;
    state.user = regularUser({
      micro_apps: { 'infosystem-costs': false, 'infosystem-resilience': true },
    });
    expect(isCostsAppOffered()).toBe(false);
    expect(isResilienceAppOffered()).toBe(true);
  });

  it('lets staff open an app without a setting, not one switched off', () => {
    state.user = regularUser({
      is_staff: true,
      micro_apps: { 'infosystem-costs': false },
    });
    expect(isCostsAppOffered()).toBe(false);
    expect(isResilienceAppOffered()).toBe(true);
  });
});
