import { describe, expect, it } from 'vitest';

import { myReportSteps } from './reportSteps';

const ME = '6f1c0e1a-0000-4000-8000-000000000001';
const RAPPORTEUR = 'role-rapporteur';

const step = (uuid: string, extra = {}) =>
  ({
    uuid,
    call_step_uuid: `cs-${uuid}`,
    status: 'active',
    per_requested_offering: false,
    contributor_proposal_role_uuid: RAPPORTEUR,
    contributors_lead_only: false,
    ...extra,
  }) as any;

const contribution = (stepUuid: string, extra = {}) =>
  ({
    uuid: `c-${stepUuid}`,
    proposal_step_uuid: stepUuid,
    contributor_uuid: ME.replace(/-/g, ''),
    delegate_uuid: null,
    status: 'pending',
    ...extra,
  }) as any;

const role = (extra = {}) =>
  ({ role_uuid: RAPPORTEUR, is_lead: false, ...extra }) as any;

describe('myReportSteps', () => {
  it("lists the user's contributions, and the steps their role will write", () => {
    const entries = myReportSteps({
      steps: [
        step('ind'),
        step('con', { status: 'pending', contributors_lead_only: true }),
      ],
      contributions: [contribution('ind')],
      roles: [role({ is_lead: true })],
      userUuid: ME,
    });
    expect(entries.map((entry) => [entry.kind, entry.step.uuid])).toEqual([
      ['contribution', 'ind'],
      ['waiting', 'con'],
    ]);
  });

  it('gives a lead-only step to the lead alone', () => {
    const entries = myReportSteps({
      steps: [
        step('ind'),
        step('con', { status: 'pending', contributors_lead_only: true }),
      ],
      contributions: [contribution('ind')],
      roles: [role()],
      userUuid: ME,
    });
    expect(entries.map((entry) => entry.step.uuid)).toEqual(['ind']);
  });

  it('leaves out an offering assessment, a withdrawn contribution and other people’s', () => {
    const entries = myReportSteps({
      steps: [
        step('tech', { per_requested_offering: true }),
        step('ind'),
        step('other'),
      ],
      contributions: [
        contribution('tech'),
        contribution('ind', { status: 'withdrawn' }),
        contribution('other', { contributor_uuid: 'someone-else' }),
      ],
      roles: [],
      userUuid: ME,
    });
    expect(entries).toEqual([]);
  });

  it('opens a started step the user writes with no slot of theirs yet', () => {
    const entries = myReportSteps({
      // Their role came after the step started: no slot was made for them.
      steps: [
        step('ind'),
        step('panel', { contributor_proposal_role_uuid: null }),
        step('other', { contributor_proposal_role_uuid: null }),
        step('new', { contributor_proposal_role_uuid: null }),
      ],
      // The slot just handed back is its holder's again.
      contributions: [
        contribution('other', {
          uuid: 'c-old',
          contributor_uuid: 'someone-else',
        }),
      ],
      roles: [role()],
      userUuid: ME,
      // A call role's contributors: the task list says so.
      tasks: [
        {
          key: 'step:panel:contribute',
          needed: 'contribute',
          call_step_uuid: 'cs-panel',
          offering_uuid: null,
        },
        // A task about a slot, left over once it is handed back, is no
        // word to open a new one.
        {
          key: 'contribution:c-old',
          needed: 'contribute',
          call_step_uuid: 'cs-other',
          offering_uuid: null,
        },
        // A slot made since the contributions were read, by a file
        // uploaded to the blank form, say: the report is still open.
        {
          key: 'contribution:c-unread',
          needed: 'contribute',
          call_step_uuid: 'cs-new',
          offering_uuid: null,
        },
      ] as any,
    });
    expect(entries.map((entry) => [entry.kind, entry.step.uuid])).toEqual([
      ['open', 'ind'],
      ['open', 'panel'],
      ['open', 'new'],
    ]);
  });

  it('opens no new slot where the user had one taken away', () => {
    const entries = myReportSteps({
      steps: [step('ind')],
      contributions: [contribution('ind', { status: 'withdrawn' })],
      roles: [role()],
      userUuid: ME,
    });
    expect(entries).toEqual([]);
  });

  it('takes a contribution handed on to the user, the open one first', () => {
    const entries = myReportSteps({
      steps: [step('ind')],
      contributions: [
        contribution('ind', { uuid: 'old', status: 'declined' }),
        contribution('ind', {
          uuid: 'handed',
          contributor_uuid: 'someone-else',
          delegate_uuid: ME,
          status: 'accepted',
        }),
      ],
      roles: [],
      userUuid: ME,
    });
    // One report per contribution, the open one first.
    expect(
      entries.map(
        (entry) => entry.kind === 'contribution' && entry.contribution.uuid,
      ),
    ).toEqual(['handed', 'old']);
  });

  it("leaves a review's slot to the review, and opens no blank report beside it", () => {
    const entries = myReportSteps({
      steps: [
        step('rev', { contributor_proposal_role_uuid: null }),
        step('ind'),
      ],
      contributions: [
        contribution('rev', { review_uuid: 'review-1', status: 'accepted' }),
        contribution('ind', { uuid: 'c-ind' }),
        contribution('ind', { uuid: 'c-ind-review', review_uuid: 'review-2' }),
      ],
      roles: [role()],
      userUuid: ME,
      tasks: [
        {
          key: 'step:rev:contribute',
          needed: 'contribute',
          call_step_uuid: 'cs-rev',
          offering_uuid: null,
        },
      ] as any,
    });
    expect(
      entries.map((entry) => [
        entry.kind,
        entry.kind === 'contribution'
          ? entry.contribution.uuid
          : entry.step.uuid,
      ]),
    ).toEqual([['contribution', 'c-ind']]);
  });

  it('opens no blank report for a task about a slot the user held', () => {
    const entries = myReportSteps({
      steps: [step('ind', { contributor_proposal_role_uuid: null })],
      // Handed back: no longer theirs to read.
      contributions: [],
      roles: [],
      userUuid: ME,
      tasks: [
        {
          key: 'contribution:c-handed',
          needed: 'contribute',
          call_step_uuid: 'cs-ind',
          offering_uuid: null,
        },
      ] as any,
      heldSlots: new Set(['c-handed']),
    });
    expect(entries).toEqual([]);
  });

  it('opens no blank report while the contributions read may be wrong', () => {
    const entries = myReportSteps({
      steps: [step('ind')],
      contributions: [],
      roles: [role()],
      userUuid: ME,
      allowOpen: false,
    });
    expect(entries).toEqual([]);
  });

  it('asks a former lead to approve the report of whoever leads now', () => {
    const entries = myReportSteps({
      steps: [step('con')],
      contributions: [
        contribution('con', { uuid: 'mine', status: 'submitted' }),
        contribution('con', {
          uuid: 'theirs',
          contributor_uuid: null,
          status: 'submitted',
          approvals: [{ is_own: true, is_current: true, status: 'pending' }],
        }),
      ],
      roles: [],
      userUuid: ME,
    });
    expect(
      entries.map((entry) => [
        entry.kind,
        'contribution' in entry && entry.contribution.uuid,
      ]),
    ).toEqual([
      ['approval', 'theirs'],
      ['contribution', 'mine'],
    ]);
  });

  it('lists a report the user is asked to approve, and none of the rest', () => {
    const report = (extra = {}) =>
      contribution('con', {
        contributor_uuid: null,
        status: 'submitted',
        approvals: [{ is_own: true, is_current: true, status: 'pending' }],
        ...extra,
      });
    const kinds = (item: any) =>
      myReportSteps({
        steps: [step('con', { contributor_proposal_role_uuid: 'role-lead' })],
        contributions: [item],
        roles: [],
        userUuid: ME,
      }).map((entry) => entry.kind);
    expect(kinds(report())).toEqual(['approval']);
    expect(
      kinds(
        report({
          approvals: [{ is_own: false, is_current: true, status: 'pending' }],
        }),
      ),
    ).toEqual([]);
    expect(
      kinds(
        report({
          approvals: [{ is_own: true, is_current: false, status: 'returned' }],
        }),
      ),
    ).toEqual([]);
  });
});
