import { describe, expect, it } from 'vitest';

import {
  getRecommendableComponents,
  offeringRequestedTotals,
} from './recommendedAmounts';

const component = (type: string, billing_type = 'limit') => ({
  type,
  name: type,
  billing_type,
});

const request = (offering: string, limits: Record<string, number>) =>
  ({
    limits,
    requested_offering: {
      uuid: offering,
      components: [component('cpu'), component('gpu'), component('x', 'usage')],
    },
  }) as any;

const rows = [
  request('offering-1', { cpu: 100, x: 5 }),
  request('offering-1', { cpu: 50, gpu: 2 }),
  request('offering-2', { gpu: 7 }),
];

describe('offeringRequestedTotals', () => {
  it('adds up the requests of the offering only', () => {
    expect(offeringRequestedTotals(rows, 'offering-1')).toEqual({
      requests: 2,
      amounts: { cpu: 150, x: 5, gpu: 2 },
    });
  });

  it('counts no requests of an offering not asked for', () => {
    expect(offeringRequestedTotals(rows, 'offering-3')).toEqual({
      requests: 0,
      amounts: {},
    });
  });
});

describe('getRecommendableComponents', () => {
  it('takes the same totals, for components billed by limit', () => {
    expect(
      getRecommendableComponents(rows, 'offering-1').map(
        ({ component, requested }) => [component.type, requested],
      ),
    ).toEqual([
      ['cpu', 150],
      ['gpu', 2],
    ]);
  });
});

describe('getRecommendableComponents over several requests', () => {
  it('finds a component listed only on a later request of the offering', () => {
    const request = (type: string, amount: number) => ({
      limits: { [type]: amount },
      requested_offering: {
        uuid: 'ro',
        components: [{ type, name: type, billing_type: 'limit' } as any],
      },
    });
    expect(
      getRecommendableComponents(
        [request('cpu', 100), request('gpu', 7)],
        'ro',
      ).map(({ component, requested }) => [component.type, requested]),
    ).toEqual([
      ['cpu', 100],
      ['gpu', 7],
    ]);
  });
});
