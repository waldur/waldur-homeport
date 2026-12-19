import { describe, expect, it } from 'vitest';
import { ProposalRoleAssignment } from 'waldur-js-client';

import { isRoleInEffect } from './proposalRoles';

const role = (fields: Partial<ProposalRoleAssignment> = {}) =>
  ({
    is_active: true,
    revoked_at: null,
    awaits_expert_contract: false,
    awaits_coi_confirmation: false,
    has_standing_conflict: false,
    ...fields,
  }) as ProposalRoleAssignment;

describe('isRoleInEffect', () => {
  it('opens the proposal for a held role with nothing pending', () => {
    expect(isRoleInEffect(role())).toBe(true);
  });

  it('leaves out a role waiting for a signed expert contract', () => {
    expect(isRoleInEffect(role({ awaits_expert_contract: true }))).toBe(false);
  });

  it.each([
    [
      'awaiting the conflict-of-interest confirmation',
      { awaits_coi_confirmation: true },
    ],
    ['with a conflict standing', { has_standing_conflict: true }],
    ['revoked', { revoked_at: '2026-12-01T00:00:00Z' }],
    ['no longer active', { is_active: false }],
  ])('leaves out a role %s', (_, fields) => {
    expect(isRoleInEffect(role(fields))).toBe(false);
  });
});
