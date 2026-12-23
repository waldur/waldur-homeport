import { describe, expect, it } from 'vitest';

import { allocationSummary, outcomeStatus } from './allocationOutcome';

const RESOURCE = 'https://example.org/api/marketplace-resources/abc/';

describe('outcomeStatus', () => {
  it.each([
    ['done', 'allocated'],
    ['pending-consumer', 'awaiting-approval'],
    ['pending-provider', 'awaiting-provider'],
    ['pending-project', 'awaiting-start'],
    ['pending-start-date', 'awaiting-start'],
    ['executing', 'provisioning'],
    ['rejected', 'refused'],
    ['erred', 'failed'],
    ['canceled', 'canceled'],
  ])('reads the order state %s as %s', (orderState, expected) => {
    expect(
      outcomeStatus({
        resource: RESOURCE,
        offeringState: 'accepted',
        orderState,
      }),
    ).toBe(expected);
  });

  it('reports a request the award dropped as not awarded', () => {
    expect(
      outcomeStatus({
        resource: null,
        change: 'removed',
        offeringState: 'accepted',
      }),
    ).toBe('not-awarded');
  });

  it('reports an item on an offering the provider has not accepted', () => {
    expect(outcomeStatus({ resource: null, offeringState: 'canceled' })).toBe(
      'offering-not-accepted',
    );
    expect(outcomeStatus({ resource: null, offeringState: 'requested' })).toBe(
      'offering-not-accepted',
    );
  });

  it('treats a resource without a reported order as allocated', () => {
    expect(
      outcomeStatus({ resource: RESOURCE, offeringState: 'accepted' }),
    ).toBe('allocated');
  });

  it('reports an item the applicant declined as declined', () => {
    expect(
      outcomeStatus({
        resource: null,
        offeringState: 'accepted',
        declined: true,
      }),
    ).toBe('declined');
  });

  it('admits it does not know when nothing explains a missing resource', () => {
    expect(outcomeStatus({ resource: null, offeringState: 'accepted' })).toBe(
      'unknown',
    );
  });
});

describe('allocationSummary', () => {
  it('says nothing when every request was allocated', () => {
    expect(allocationSummary(['allocated', 'allocated'])).toBeNull();
    expect(allocationSummary([])).toBeNull();
  });

  it('lists orders awaiting the provider as ordered, not as unallocated', () => {
    expect(
      allocationSummary([
        'awaiting-provider',
        'awaiting-provider',
        'awaiting-provider',
      ]),
    ).toBe('3 requests ordered: 3 awaiting the provider.');
  });

  it('breaks down a mix of allocated and waiting orders', () => {
    expect(
      allocationSummary([
        'awaiting-provider',
        'allocated',
        'provisioning',
        'awaiting-approval',
        'awaiting-start',
      ]),
    ).toBe(
      '5 requests ordered: 1 allocated, 1 awaiting approval, 1 awaiting the provider, 1 waiting for the project to start, 1 being provisioned.',
    );
  });

  it('counts what could not be allocated', () => {
    expect(allocationSummary(['refused', 'failed', 'allocated'])).toBe(
      '2 of 3 requests could not be allocated.',
    );
    // No order was placed: provision_error rows read as unknown.
    expect(allocationSummary(['unknown', 'offering-not-accepted'])).toBe(
      '2 of 2 requests could not be allocated.',
    );
  });

  it('adds the waiting orders after a failure', () => {
    expect(
      allocationSummary(['awaiting-provider', 'refused', 'allocated']),
    ).toBe(
      '1 of 3 requests could not be allocated. The rest: 1 allocated, 1 awaiting the provider.',
    );
  });

  it('leaves out the requests the award dropped', () => {
    expect(allocationSummary(['allocated', 'not-awarded'])).toBeNull();
    expect(allocationSummary(['not-awarded'])).toBeNull();
    expect(allocationSummary(['awaiting-provider', 'not-awarded'])).toBe(
      '1 request ordered: 1 awaiting the provider.',
    );
    expect(allocationSummary(['refused', 'not-awarded', 'allocated'])).toBe(
      '1 of 2 requests could not be allocated.',
    );
  });

  it('leaves out the items the applicant declined', () => {
    expect(allocationSummary(['allocated', 'declined'])).toBeNull();
    expect(allocationSummary(['declined'])).toBeNull();
    expect(allocationSummary(['awaiting-start', 'declined'])).toBe(
      '1 request ordered: 1 waiting for the project to start.',
    );
    expect(allocationSummary(['canceled', 'declined'])).toBe(
      'The request could not be allocated.',
    );
  });
});
