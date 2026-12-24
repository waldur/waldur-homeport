import { describe, expect, it } from 'vitest';

import { isOverruled, offeringsToPickFor, verdictOf } from './assessments';

const assessment = (overrides = {}) =>
  ({
    proposal_step_uuid: 'run-1',
    requested_offering_uuid: 'hpc',
    offering_name: 'HPC',
    status: 'submitted',
    is_additional: false,
    is_picked: false,
    stands: true,
    can_pick: false,
    ...overrides,
  }) as any;

describe('verdictOf', () => {
  it('gives the outcome of a submitted assessment only', () => {
    expect(verdictOf({ status: 'submitted', outcome: 'rejected' })).toBe(
      'rejected',
    );
    expect(
      verdictOf({ status: 'withdrawn', outcome: 'rejected' }),
    ).toBeUndefined();
  });
});

describe('isOverruled', () => {
  it('is the offering’s own submitted one that does not stand', () => {
    expect(isOverruled(assessment({ stands: false }))).toBe(true);
    expect(isOverruled(assessment())).toBe(false);
    expect(
      isOverruled(assessment({ stands: false, status: 'withdrawn' })),
    ).toBe(false);
    expect(
      isOverruled(assessment({ stands: false, is_additional: true })),
    ).toBe(false);
  });
});

describe('offeringsToPickFor', () => {
  it('names each offering without a pick once', () => {
    const rows = [
      assessment({ can_pick: true }),
      assessment({ can_pick: true, is_additional: true }),
      assessment({
        requested_offering_uuid: 'gpu',
        offering_name: 'GPU',
        can_pick: true,
      }),
      assessment({
        requested_offering_uuid: 'gpu',
        offering_name: 'GPU',
        is_picked: true,
      }),
    ];
    expect(offeringsToPickFor(rows)).toEqual(['HPC']);
  });

  it('asks again on a later run of the step', () => {
    expect(
      offeringsToPickFor([
        assessment({ is_picked: true }),
        assessment({ proposal_step_uuid: 'run-2', can_pick: true }),
      ]),
    ).toEqual(['HPC']);
  });
});
