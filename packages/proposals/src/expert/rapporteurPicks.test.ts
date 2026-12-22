import { describe, expect, it } from 'vitest';

import {
  candidateRefusal,
  chairedPanels,
  contractLabel,
  expertiseMatchLabel,
  isCurrentHolder,
  openRejections,
  pickingRefusal,
  pickingStepKeys,
  pickProgress,
  pickState,
  planPick,
  workloadLabel,
} from './rapporteurPicks';

const candidate = (uuid: string, extra = {}) => ({
  uuid,
  has_recorded_conflict: null,
  holds_other_role: false,
  held_role_name: null,
  ...extra,
});

const holder = (
  uuid: string,
  user: string,
  isLead: boolean,
  approval: '' | 'proposed' | 'approved' = '',
) => ({
  uuid,
  user_uuid: user,
  user_full_name: `Expert ${user}`,
  is_lead: isLead,
  approval_state: approval,
});

describe('chairedPanels', () => {
  it('lists only the panels the user chairs, per round', () => {
    const rows = [
      {
        round_uuid: 'r1',
        round_name: 'Cut-off 1',
        round_cutoff_time: null,
        call_uuid: 'c1',
        call_name: 'Call 1',
        panels: [
          { uuid: 'p1', name: 'Physics', is_chair: true },
          { uuid: 'p2', name: 'Chemistry', is_chair: false },
        ],
      },
      {
        round_uuid: 'r2',
        round_name: 'Cut-off 2',
        round_cutoff_time: null,
        call_uuid: 'c1',
        call_name: 'Call 1',
        panels: [{ uuid: 'p2', name: 'Chemistry', is_chair: false }],
      },
    ] as any;
    expect(chairedPanels(rows)).toEqual([
      expect.objectContaining({
        key: 'r1:p1',
        callUuid: 'c1',
        roundUuid: 'r1',
        panelUuid: 'p1',
        panelName: 'Physics',
      }),
    ]);
  });

  it('is empty for a user who chairs no panel', () => {
    expect(chairedPanels([])).toEqual([]);
  });
});

describe('candidateRefusal', () => {
  it('refuses a recorded conflict and another role on the proposal', () => {
    expect(
      candidateRefusal(candidate('a', { has_recorded_conflict: true })),
    ).toMatch(/conflict of interest/);
    expect(
      candidateRefusal(
        candidate('a', { holds_other_role: true, held_role_name: 'Chair' }),
      ),
    ).toMatch(/Already Chair/);
    expect(candidateRefusal(candidate('a'))).toBeUndefined();
  });
});

describe('planPick', () => {
  it('assigns the lead and the second into empty places', () => {
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'lead',
        holders: [],
        maxHolders: 2,
      }),
    ).toEqual({ assign: { isLead: true } });
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'second',
        holders: [holder('h1', 'b', true)],
        maxHolders: 2,
      }),
    ).toEqual({ assign: { isLead: false } });
  });

  it('withdraws a lead pick still waiting for approval to pick another', () => {
    const lead = holder('h1', 'b', true, 'proposed');
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'lead',
        holders: [lead],
        maxHolders: 2,
      }),
    ).toEqual({ revoke: lead, assign: { isLead: true } });
  });

  it('refuses to replace a pick that took effect', () => {
    const plan = planPick({
      candidate: candidate('a'),
      slot: 'lead',
      holders: [holder('h1', 'b', true)],
      maxHolders: 2,
    });
    expect(plan.refusal).toMatch(/only a call manager/);
    const second = planPick({
      candidate: candidate('a'),
      slot: 'second',
      holders: [holder('h1', 'b', true), holder('h2', 'c', false, 'approved')],
      maxHolders: 2,
    });
    expect(second.refusal).toMatch(/only a call manager/);
  });

  it('replaces a waiting second when both places are taken', () => {
    const waiting = holder('h2', 'c', false, 'proposed');
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'second',
        holders: [holder('h1', 'b', true), waiting],
        maxHolders: 2,
      }),
    ).toEqual({ revoke: waiting, assign: { isLead: false } });
  });

  it('makes a second the lead while the role has none', () => {
    const own = holder('h2', 'a', false);
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'lead',
        holders: [own],
        maxHolders: 2,
      }),
    ).toEqual({ revoke: undefined, setLead: own });
  });

  it('refuses the slot the candidate already holds, and a conflict', () => {
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'second',
        holders: [holder('h1', 'a', true)],
        maxHolders: 2,
      }).refusal,
    ).toBe('Already the lead.');
    expect(
      planPick({
        candidate: candidate('a', { has_recorded_conflict: true }),
        slot: 'lead',
        holders: [],
        maxHolders: 2,
      }).refusal,
    ).toMatch(/conflict of interest/);
  });

  it('has no limit without max_holders', () => {
    expect(
      planPick({
        candidate: candidate('a'),
        slot: 'second',
        holders: [holder('h1', 'b', true), holder('h2', 'c', false)],
        maxHolders: null,
      }),
    ).toEqual({ assign: { isLead: false } });
  });
});

describe('isCurrentHolder and pickState', () => {
  it('leaves out revoked and rejected picks', () => {
    expect(
      isCurrentHolder({
        revoked_at: null,
        is_active: true,
        approval_state: '',
      }),
    ).toBe(true);
    expect(
      isCurrentHolder({
        revoked_at: '2027-01-01',
        is_active: false,
        approval_state: 'rejected',
      }),
    ).toBe(false);
  });

  const state = (extra = {}) =>
    pickState({
      approval_state: '',
      revoked_at: null,
      has_standing_conflict: null,
      awaits_expert_contract: null,
      awaits_coi_confirmation: null,
      ...extra,
    }).label;

  it('says where a pick stands, as far as the reader knows', () => {
    expect(state({ approval_state: 'proposed' })).toBe('Waiting for approval');
    expect(state({ approval_state: 'rejected' })).toBe('Rejected');
    expect(state()).toBe('Picked');
    expect(state({ awaits_expert_contract: true })).toBe(
      'No signed contract yet',
    );
    expect(
      state({ awaits_expert_contract: false, awaits_coi_confirmation: false }),
    ).toBe('Has access');
  });
});

describe('pickProgress and contractLabel', () => {
  const now = new Date('2027-03-10T12:00:00Z');
  const progress = (extra = {}, contract?: any) =>
    pickProgress(
      {
        approval_state: '',
        report_state: null,
        report_due_at: null,
        ...extra,
      },
      contract,
      now,
    );

  it('waits for approval before anything else', () => {
    expect(progress({ approval_state: 'proposed' }, 'signed').label).toBe(
      'Waiting for approval',
    );
  });

  it('follows the contract until the report starts', () => {
    expect(progress({}, 'none').label).toBe('No contract yet');
    expect(progress({}, 'sent')).toEqual({
      label: 'Contract not yet signed',
      variant: 'warning',
    });
    expect(progress({}, 'signed').label).toBe('Contract signed');
    expect(progress({}, 'not_required').label).toBe('Picked');
  });

  it('then says when the report is due, and when it is in', () => {
    const due = progress(
      { report_state: 'due', report_due_at: '2027-03-20T12:00:00Z' },
      'signed',
    );
    expect(due.label).toMatch(/^Report due /);
    expect(due.variant).toBe('warning');
    const overdue = progress(
      { report_state: 'due', report_due_at: '2027-03-01T12:00:00Z' },
      'signed',
    );
    expect(overdue.label).toMatch(/^Report overdue since /);
    expect(overdue.variant).toBe('danger');
    expect(progress({ report_state: 'submitted' }, 'signed').label).toBe(
      'Report submitted',
    );
  });

  it('shows no contract where the call requires none', () => {
    expect(contractLabel('not_required')).toBeUndefined();
    expect(contractLabel('signed')?.variant).toBe('success');
  });
});

describe('expertiseMatchLabel', () => {
  it('shows the match as a percentage, or that there is no profile', () => {
    expect(expertiseMatchLabel({ expertise_match: 0.7249 })).toBe(
      'Expertise match 72%',
    );
    expect(expertiseMatchLabel({ expertise_match: 0 })).toBe(
      'Expertise match 0%',
    );
    expect(expertiseMatchLabel({ expertise_match: null })).toBe(
      'Expertise not scored',
    );
  });
});

describe('workloadLabel', () => {
  it('counts lead and second, with the limit when the call sets one', () => {
    expect(
      workloadLabel({
        round_count: 3,
        round_lead_count: 1,
        round_second_count: 2,
        workload_limit: 6,
      }),
    ).toBe('3 this cut-off (1 lead, 2 second); limit 6');
  });
});

describe('pickingStepKeys and pickingRefusal', () => {
  const steps = [
    { key: 'chair', kind: 'assignment' as const, assigns_roles: ['c-1'] },
    {
      key: 'rapporteurs',
      kind: 'assignment' as const,
      assigns_roles: ['0a1b2c3d-4e5f-4071-8293-a4b5c6d7e8f9'],
    },
    { key: 'report', kind: 'assessment' as const, assigns_roles: [] },
  ];

  it('finds the assignment steps picking the roles, whatever the UUID form', () => {
    expect([
      ...pickingStepKeys(steps, ['0a1b2c3d4e5f40718293a4b5c6d7e8f9']),
    ]).toEqual(['rapporteurs']);
  });

  it('refuses a proposal not at such a step, or no longer evaluated', () => {
    const keys = new Set(['rapporteurs']);
    expect(
      pickingRefusal(
        { state: 'in_review', workflow_step: 'rapporteurs' },
        keys,
      ),
    ).toBeUndefined();
    expect(
      pickingRefusal({ state: 'in_review', workflow_step: 'chair' }, keys),
    ).toMatch(/rapporteur assignment step/);
    expect(
      pickingRefusal({ state: 'accepted', workflow_step: null }, keys),
    ).toMatch(/no longer being evaluated/);
    // The steps not known: the backend decides.
    expect(
      pickingRefusal({ state: 'submitted', workflow_step: 'chair' }, undefined),
    ).toBeUndefined();
  });
});

describe('openRejections', () => {
  const row = (uuid: string, user: string, extra = {}) => ({
    uuid,
    role_uuid: 'rap',
    user_uuid: user,
    approval_state: 'rejected' as const,
    approval_decided_at: '2027-03-01T00:00:00Z',
    revoked_at: '2027-03-01T00:00:00Z',
    is_active: false,
    created: '2027-02-01T00:00:00Z',
    ...extra,
  });

  it('keeps the latest rejection per expert who holds the role no more', () => {
    const older = row('r1', 'a');
    const newer = row('r2', 'a', {
      approval_decided_at: '2027-03-05T00:00:00Z',
    });
    const repicked = row('r3', 'b');
    const holder = row('h1', 'b', {
      approval_state: '',
      revoked_at: null,
      is_active: true,
    });
    const otherRole = row('r4', 'c', { role_uuid: 'chair' });
    expect(
      openRejections([older, newer, repicked, holder, otherRole], 'rap'),
    ).toEqual([newer]);
  });
});
