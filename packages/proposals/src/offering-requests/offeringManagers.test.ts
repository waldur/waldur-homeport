import { describe, expect, it } from 'vitest';
import type { RequestedOfferingStates } from 'waldur-js-client';

import { needsOfferingManagers } from './offeringManagers';

const row = (values: {
  offering_managers_count?: number;
  team_steps_count?: number;
  state?: RequestedOfferingStates;
}) => ({
  offering_managers_count: 0,
  team_steps_count: 2,
  state: 'accepted' as const,
  ...values,
});

describe('needsOfferingManagers', () => {
  it('asks for managers when the call hands the team steps and it has none', () => {
    expect(needsOfferingManagers(row({}))).toBe(true);
    expect(needsOfferingManagers(row({ state: 'requested' }))).toBe(true);
  });

  it('is quiet once someone manages the offering', () => {
    expect(needsOfferingManagers(row({ offering_managers_count: 1 }))).toBe(
      false,
    );
  });

  it('is quiet when no step needs the team', () => {
    expect(needsOfferingManagers(row({ team_steps_count: 0 }))).toBe(false);
  });

  it('is quiet for a request that was rejected', () => {
    expect(needsOfferingManagers(row({ state: 'canceled' }))).toBe(false);
  });
});
