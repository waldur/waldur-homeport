import { describe, expect, it } from 'vitest';
import { StepContributionReopening } from 'waldur-js-client';

import { isContributionOpen, isContributionWorkOpen } from './contributionText';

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
