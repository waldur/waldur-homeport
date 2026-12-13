import { describe, expect, it, vi } from 'vitest';

import {
  firstTabWithResults,
  getSearchLayout,
  getSearchPlaceholder,
  toCallItem,
  toProposalItem,
  toReviewItem,
} from './callSearch';

vi.mock('@/features/connect', () => ({ isFeatureVisible: () => true }));

const role = (scope_type: string, extra = {}) => ({ scope_type, ...extra });

const applicant = { uuid: 'applicant', permissions: [role('proposal')] };
const owner = { uuid: 'owner', permissions: [role('customer')] };
const callManager = {
  uuid: 'manager',
  permissions: [
    role('call', {
      role_name: 'CALL.MANAGER',
      scope_uuid: 'call-1',
      customer_uuid: 'org-1',
    }),
  ],
};
const organizer = {
  uuid: 'organizer',
  permissions: [
    role('call_organizer', {
      role_name: 'CUSTOMER.CALL_ORGANIZER',
      scope_uuid: 'cmo-1',
      customer_uuid: 'org-1',
    }),
  ],
};

describe('getSearchLayout', () => {
  it('searches nothing of calls in marketplace mode', () => {
    expect(getSearchLayout(callManager, 'marketplace')).toEqual({
      groups: ['organizations', 'projects', 'resources'],
      searchesCalls: false,
      callsFirst: false,
    });
  });

  it('leads with call objects in calls mode, whatever the roles', () => {
    expect(getSearchLayout(owner, 'calls').groups).toEqual([
      'proposals',
      'calls',
      'reviews',
      'organizations',
      'projects',
      'resources',
    ]);
  });

  it('leads with call objects in both mode for a user with call roles only', () => {
    for (const user of [applicant, callManager, organizer]) {
      expect(getSearchLayout(user, 'both').callsFirst).toBe(true);
    }
    const reviewer = { permissions: [role('round')] };
    expect(getSearchLayout(reviewer, 'both').callsFirst).toBe(true);
  });

  it('puts call objects after the marketplace for anyone with a project or organisation role', () => {
    const both = {
      permissions: [...callManager.permissions, role('project')],
    };
    for (const user of [owner, both, { permissions: [] }]) {
      const layout = getSearchLayout(user, 'both');
      expect(layout.callsFirst).toBe(false);
      expect(layout.groups).toEqual([
        'organizations',
        'projects',
        'resources',
        'proposals',
        'calls',
        'reviews',
      ]);
    }
  });
});

describe('getSearchPlaceholder', () => {
  it('names what is searched, first things first', () => {
    expect(getSearchPlaceholder(getSearchLayout(owner, 'calls'))).toBe(
      'Search proposals, calls, reviews…',
    );
    expect(getSearchPlaceholder(getSearchLayout(owner, 'both'))).toBe(
      'Search organizations, projects, resources, calls…',
    );
    expect(getSearchPlaceholder(getSearchLayout(owner, 'marketplace'))).toBe(
      'Search...',
    );
  });
});

const proposal = {
  uuid: 'proposal-1',
  name: 'Ocean model',
  slug: 'NATIONAL-202611-010',
  call_uuid: 'call-1',
  call_name: 'Regular access',
  call_managing_organisation_uuid: 'cmo-1',
  created_by_uuid: 'applicant',
  offering_team_providers: [],
} as any;

describe('toProposalItem', () => {
  it('opens the call-manager page for the call team', () => {
    for (const user of [callManager, organizer]) {
      expect(toProposalItem(user, proposal)).toMatchObject({
        title: 'Ocean model',
        subtitle: 'NATIONAL-202611-010 · Regular access',
        to: 'call-management.proposal-details',
        params: { uuid: 'org-1', proposal_uuid: 'proposal-1' },
      });
    }
  });

  it("opens the applicant's page for its applicant", () => {
    expect(toProposalItem(applicant, proposal)).toMatchObject({
      to: 'proposals.manage-proposal',
      params: { proposal_uuid: 'proposal-1' },
    });
  });

  it("opens the applicant's page for a call manager on the proposal's own team", () => {
    const user = { ...callManager, uuid: 'applicant' };
    expect(toProposalItem(user, proposal).to).toBe('proposals.manage-proposal');
  });

  it("opens the proposal's own page for staff, who hold no call role", () => {
    const staff = { uuid: 'staff', is_staff: true, permissions: [] };
    expect(toProposalItem(staff, proposal).to).toBe(
      'proposals.manage-proposal',
    );
  });

  it("does not take another call's role for this one", () => {
    const other = {
      ...proposal,
      call_uuid: 'call-2',
      call_managing_organisation_uuid: 'cmo-2',
    };
    expect(toProposalItem(callManager, other).to).toBe(
      'proposals.manage-proposal',
    );
  });
});

const review = {
  uuid: 'review-1',
  proposal_uuid: 'proposal-1',
  proposal_name: 'Ocean model',
  proposal_slug: 'NATIONAL-202611-010',
  reviewer_uuid: 'reviewer',
  reviewer_full_name: 'Ada Lovelace',
  anonymous_reviewer_name: null,
  call_uuid: 'call-1',
  call_managing_organisation_uuid: 'cmo-1',
} as any;

describe('toReviewItem', () => {
  it('opens the review page for its reviewer', () => {
    expect(toReviewItem({ uuid: 'reviewer' }, review)).toMatchObject({
      title: 'Ocean model',
      subtitle: 'NATIONAL-202611-010 · Ada Lovelace',
      to: 'proposal-review',
      params: { review_uuid: 'review-1' },
    });
  });

  it('opens the review page for the call team, as their review list does', () => {
    for (const member of [callManager, organizer]) {
      expect(toReviewItem(member, review)).toMatchObject({
        to: 'proposal-review',
        params: { review_uuid: 'review-1' },
      });
    }
  });

  it('opens the review page for staff and support', () => {
    for (const operator of [
      { uuid: 'staff', is_staff: true, permissions: [] },
      { uuid: 'support', is_support: true, permissions: [] },
    ]) {
      expect(toReviewItem(operator, review).to).toBe('proposal-review');
    }
  });

  it("does not take another call's role for this one", () => {
    const other = {
      ...review,
      call_uuid: 'call-2',
      call_managing_organisation_uuid: 'cmo-2',
    };
    expect(toReviewItem(callManager, other).to).toBe(
      'proposals.manage-proposal',
    );
  });

  it("opens the proposal's page on the review for its applicant", () => {
    expect(toReviewItem(applicant, review)).toMatchObject({
      to: 'proposals.manage-proposal',
      params: { proposal_uuid: 'proposal-1', review_uuid: 'review-1' },
    });
  });

  it('names a hidden reviewer only as the server does', () => {
    const anonymous = {
      ...review,
      reviewer_uuid: null,
      reviewer_full_name: '',
      anonymous_reviewer_name: 'Reviewer 2',
    };
    expect(toReviewItem(applicant, anonymous).subtitle).toBe(
      'NATIONAL-202611-010 · Reviewer 2',
    );
  });
});

describe('toCallItem', () => {
  const call = {
    uuid: 'call-1',
    name: 'Regular access',
    slug: 'regular',
    customer_name: 'EuroHPC',
  };

  it('opens the management page of a call the user manages', () => {
    expect(toCallItem(call, true)).toMatchObject({
      subtitle: 'regular · EuroHPC',
      to: 'protected-call.main',
      params: { call_uuid: 'call-1' },
    });
  });

  it('opens the public page of any other call', () => {
    expect(toCallItem(call, false).to).toBe('public-call.details');
  });
});

describe('firstTabWithResults', () => {
  const layout = getSearchLayout(owner, 'calls');

  it('opens on the first group, in the layout order, that found something', () => {
    expect(
      firstTabWithResults(layout, { proposals: 0, reviews: 2, projects: 5 }),
    ).toBe('reviews');
  });

  it('stays on All results when nothing was found', () => {
    expect(firstTabWithResults(layout, { proposals: 0, calls: 0 })).toBe('all');
  });
});
