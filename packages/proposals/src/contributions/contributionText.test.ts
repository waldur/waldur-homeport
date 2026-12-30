import { describe, expect, it } from 'vitest';
import { StepContributionReopening } from 'waldur-js-client';

import {
  isContributionOpen,
  isContributionWorkOpen,
  isContributionListed,
} from './contributionText';

const revising = { is_being_revised: true } as StepContributionReopening;
const revised = { is_being_revised: false } as StepContributionReopening;

describe('isContributionOpen', () => {
  it('is open while its step runs and it is not submitted', () => {
    expect(
      isContributionOpen(
        { status: 'active' },
        { status: 'pending', reopening: null },
      ),
    ).toBe(true);
    expect(
      isContributionOpen(
        { status: 'active' },
        { status: 'submitted', reopening: null },
      ),
    ).toBe(false);
  });

  it('is open on a completed step only while being revised', () => {
    const step = { status: 'completed' } as const;
    expect(
      isContributionOpen(step, { status: 'accepted', reopening: revising }),
    ).toBe(true);
    expect(
      isContributionOpen(step, { status: 'accepted', reopening: null }),
    ).toBe(false);
    expect(isContributionWorkOpen(step, { reopening: revised })).toBe(false);
  });

  it('is closed on a step that was skipped, whatever was reopened', () => {
    expect(
      isContributionOpen(
        { status: 'skipped' },
        { status: 'pending', reopening: revising },
      ),
    ).toBe(false);
  });
});

describe('isContributionListed', () => {
  const slot = (extra = {}) =>
    ({
      review_uuid: null,
      status: 'pending',
      submitted_at: null,
      ...extra,
    }) as any;

  it('leaves out reviews, shown as such', () => {
    expect(isContributionListed(slot({ review_uuid: 'r' }), true)).toBe(false);
  });

  it('leaves out a slot taken out before any work', () => {
    for (const status of ['withdrawn', 'declined', 'expired']) {
      expect(isContributionListed(slot({ status }), false)).toBe(false);
    }
    expect(
      isContributionListed(
        slot({ status: 'withdrawn', submitted_at: '2026-01-01' }),
        false,
      ),
    ).toBe(true);
  });

  it('keeps one paused on a running step', () => {
    expect(isContributionListed(slot({ status: 'expired' }), true)).toBe(true);
  });
});
