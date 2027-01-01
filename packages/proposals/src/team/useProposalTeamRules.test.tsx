import { renderHookWithProviders } from '@/test/harness';
import { describe, expect, it, vi } from 'vitest';
import { Grants, holdsPermission } from 'waldur-api-client';

import { ProposalViewer } from './teamRules';
import { useProposalTeamRules } from './useProposalTeamRules';

const proposal = (extra = {}) =>
  ({
    uuid: 'p1',
    state: 'draft',
    call_uuid: 'c1',
    call_managing_organisation_uuid: 'o1',
    created_by_uuid: 'creator',
    ...extra,
  }) as any;

const ROLES = ['PROPOSAL.MANAGER', 'PROPOSAL.ADMIN', 'PROPOSAL.MEMBER'];

// A viewer as a micro-app knows them: from the grants it reads.
const viewerOf = (role_name: string): ProposalViewer => {
  const grants: Grants = {
    userUuid: 'viewer',
    isStaff: false,
    permissions: [{ scope_type: 'proposal', scope_uuid: 'p1', role_name }],
    roles: new Map([['PROPOSAL.MANAGER', new Set(['PROPOSAL.MANAGE'])]]),
  } as any;
  return {
    uuid: grants.userUuid,
    permissions: grants.permissions,
    can: (permission, { scopeId }) =>
      holdsPermission(grants, permission, [
        { type: 'proposal', uuid: scopeId },
        { type: 'call', uuid: scopeId },
      ]),
    proposalRoleNames: ROLES,
  };
};

const rulesFor = (...args: Parameters<typeof useProposalTeamRules>) =>
  renderHookWithProviders(() => useProposalTeamRules(...args)).result.current;

describe('useProposalTeamRules', () => {
  it('lets a manager of a draft run its team', () => {
    const rules = rulesFor(viewerOf('PROPOSAL.MANAGER'), proposal());
    expect(rules.dropdown).toEqual({
      roles: ROLES,
      canAddUser: true,
      canInvite: true,
    });
    expect(rules.canManageTeam).toBe(true);
    expect(rules.canOversee).toBe(false);
    expect(rules.teamNote).toBeNull();
  });

  it('tells a member who may change the team', () => {
    const rules = rulesFor(viewerOf('PROPOSAL.MEMBER'), proposal());
    expect(rules.dropdown).toBeNull();
    expect(rules.readOnly).toBe(true);
    expect(rules.teamNote).toBe(
      'Only the proposal manager can change the proposal team.',
    );
  });

  it('says why the team is read-only, whoever looks', () => {
    const rules = rulesFor(viewerOf('PROPOSAL.MANAGER'), proposal(), {
      readOnlyReason: 'The call is archived.',
    });
    expect(rules.dropdown).toBeNull();
    expect(rules.canManageTeam).toBe(false);
    expect(rules.teamNote).toBe('The call is archived.');
  });

  it('has no rules without a proposal, and allows nothing without a viewer', () => {
    expect(rulesFor(viewerOf('PROPOSAL.MANAGER'), undefined)).toBeUndefined();
    const rules = rulesFor(undefined, proposal());
    expect(rules.dropdown).toBeNull();
    expect(rules.canManageTeam).toBe(false);
  });

  it.each([
    [true, 1],
    [false, 0],
  ])(
    'on a team change, with one manager per proposal %s, tells of a hand-over %s times',
    (call_single_proposal_manager, times) => {
      const onHandOver = vi.fn();
      rulesFor(
        viewerOf('PROPOSAL.MANAGER'),
        proposal({ call_single_proposal_manager }),
        { onHandOver },
      ).onTeamChange();
      expect(onHandOver).toHaveBeenCalledTimes(times);
    },
  );
});
