import { describe, expect, it } from 'vitest';

import { reopeningMode } from './reopening';

const step = (overrides) =>
  ({ uuid: overrides.step, order: 1, run_uuid: null, ...overrides }) as any;

const review = step({ step: 'review', status: 'completed', order: 1 });
const next = step({ step: 'next', status: 'active', order: 2 });
const decision = step({
  step: 'decision',
  status: 'pending',
  order: 3,
  is_allocation_decision: true,
});
const proposal = {
  state: 'in_review',
  awaiting_manual_advance: false,
  workflow_step: 'next',
} as any;

describe('reopeningMode', () => {
  it('reopens the work of a running step with the step', () => {
    const running = { ...review, status: 'active' };
    expect(reopeningMode(proposal, running, [running, decision])).toBe(
      'running',
    );
  });

  it('reopens a completed step as a revision until the decision', () => {
    expect(reopeningMode(proposal, review, [review, next, decision])).toBe(
      'revision',
    );
    expect(
      reopeningMode(proposal, review, [
        review,
        { ...next, status: 'completed' },
        { ...decision, status: 'completed' },
      ]),
    ).toBeNull();
  });

  it('reopens nothing on a step that did not complete or a closed proposal', () => {
    expect(
      reopeningMode(proposal, { ...review, status: 'skipped' }, [review, next]),
    ).toBeNull();
    expect(
      reopeningMode({ ...proposal, state: 'accepted' }, review, [review, next]),
    ).toBeNull();
  });

  it('never restarts a completed step for an assessment that does not stand', () => {
    const parked = {
      ...proposal,
      awaiting_manual_advance: true,
      workflow_step: review.uuid,
    };
    expect(reopeningMode(parked, review, [review, decision])).toBe('running');
    expect(reopeningMode(parked, review, [review, decision], false)).toBeNull();
    // Where the step stays completed, or runs, it is reopened as any other.
    expect(
      reopeningMode(proposal, review, [review, next, decision], false),
    ).toBe('revision');
    const running = { ...review, status: 'active' };
    expect(reopeningMode(proposal, running, [running], false)).toBe('running');
  });
});
