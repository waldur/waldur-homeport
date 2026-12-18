import { describe, expect, it } from 'vitest';

import { getScopeLink } from './scopeLinks';

const uuid = 'a'.repeat(32);

describe('getScopeLink', () => {
  it.each([
    ['marketplace.order', 'marketplace-orders.details', { order_uuid: uuid }],
    [
      'marketplace.resource',
      'marketplace-resource-details',
      { resource_uuid: uuid },
    ],
    ['structure.project', 'project.dashboard', { uuid }],
    ['structure.customer', 'organization.dashboard', { uuid }],
    ['proposal.proposal', 'proposals.manage-proposal', { proposal_uuid: uuid }],
    ['proposal.review', 'proposal-review', { review_uuid: uuid }],
    ['support.issue', 'support.detail', { issue_uuid: uuid }],
  ])('opens %s at its route', (scope_type, state, params) => {
    expect(getScopeLink({ scope_type, scope_uuid: uuid })).toMatchObject({
      state,
      params,
    });
  });

  it('has no link for an invoice, an unknown type or a missing scope', () => {
    expect(
      getScopeLink({ scope_type: 'invoices.invoice', scope_uuid: uuid }),
    ).toBeNull();
    expect(
      getScopeLink({ scope_type: 'other.thing', scope_uuid: uuid }),
    ).toBeNull();
    expect(getScopeLink({ scope_type: null, scope_uuid: '' })).toBeNull();
  });
});
