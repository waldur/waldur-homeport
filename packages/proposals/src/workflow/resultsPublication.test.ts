import { describe, expect, it } from 'vitest';
import { ProposalWorkflowStepInstance } from 'waldur-js-client';

import {
  applicantCurrentStep,
  asApplicantReads,
  awaitsResults,
  resultsReleased,
} from './resultsPublication';

const step = (overrides: Partial<ProposalWorkflowStepInstance>) =>
  ({
    uuid: 'assessment',
    status: 'completed',
    outcome: 'infeasible',
    outcome_reason: 'Too large',
    rejection_reason: null,
    completed_at: '2026-12-01T10:00:00Z',
    completed_by: 'Ada',
    released_at: '2026-12-02T10:00:00Z',
    applicant_visibility_timing: 'at_results_publication',
    ...overrides,
  }) as ProposalWorkflowStepInstance;

const decision = (status: ProposalWorkflowStepInstance['status']) =>
  step({
    uuid: 'decision',
    is_allocation_decision: true,
    applicant_visibility_timing: 'on_completion',
    status,
  });

const inReview = { state: 'in_review', decision_held: false } as any;

describe('resultsReleased', () => {
  it.each([
    ['accepted', false, 'pending', true],
    ['rejected', false, 'pending', true],
    ['in_review', false, 'active', false],
    // An award waiting for the applicant's response.
    ['in_review', false, 'completed', true],
    ['in_review', false, 'expired', true],
    ['in_review', true, 'completed', false],
    // Withdrawn before the decision, and an award declined after it.
    ['canceled', null, 'pending', false],
    ['canceled', null, 'completed', true],
  ])('%s, held %s, decision %s: %s', (state, held, status, released) => {
    expect(
      resultsReleased({ state, decision_held: held } as any, [
        decision(status as any),
      ]),
    ).toBe(released);
  });
});

describe('awaitsResults', () => {
  it('holds only for a step shown at results publication', () => {
    const steps = [step({}), decision('pending')];
    expect(awaitsResults(steps[0], inReview, steps)).toBe(true);
    expect(awaitsResults(steps[1], inReview, steps)).toBe(false);
  });
});

describe('asApplicantReads', () => {
  it('keeps a finished step under way until the results are out', () => {
    const steps = [step({}), decision('active')];
    expect(asApplicantReads(steps, inReview)[0]).toMatchObject({
      status: 'active',
      outcome: null,
      outcome_reason: '',
      completed_at: null,
      completed_by: null,
      released_at: null,
    });
    const out = [step({}), decision('completed')];
    expect(asApplicantReads(out, inReview)).toEqual(out);
  });

  it('keeps a held decision under way, and the step waiting for it', () => {
    const read = asApplicantReads([step({}), decision('completed')], {
      state: 'in_review',
      decision_held: true,
    } as any);
    expect(read.map((s) => s.status)).toEqual(['active', 'active']);
  });

  it('leaves a step alone that has not run, or is shown on completion', () => {
    const steps = [
      step({ status: 'pending' }),
      step({ applicant_visibility_timing: 'on_completion' }),
      decision('pending'),
    ];
    expect(asApplicantReads(steps, inReview)).toEqual(steps);
  });

  it('names no due date for a step waiting for the results', () => {
    const due = { status: 'active', deadline: '2026-12-01T10:00:00Z' } as const;
    const steps = [
      step(due),
      step({ ...due, applicant_visibility_timing: 'on_completion' }),
    ];
    expect(asApplicantReads(steps, inReview).map((s) => s.deadline)).toEqual([
      null,
      due.deadline,
    ]);
  });

  it('drops such a step of a withdrawn proposal, the results never coming', () => {
    const steps = [step({}), decision('skipped')];
    const withdrawn = { ...inReview, state: 'canceled' };
    expect(asApplicantReads(steps, withdrawn)).toEqual([steps[1]]);
    // An award declined after the results: they were out.
    const declined = [step({}), decision('completed')];
    expect(asApplicantReads(declined, withdrawn)).toEqual(declined);
  });
});

describe('applicantCurrentStep', () => {
  const held = step({ status: 'active' });
  const response = step({
    uuid: 'response',
    status: 'active',
    applicant_visibility_timing: 'on_completion',
  });

  it('prefers a step really running to one waiting for the results', () => {
    expect(applicantCurrentStep([held, response], inReview)).toBe(response);
  });

  it('is the waiting step when nothing else runs', () => {
    expect(
      applicantCurrentStep([held, decision('pending')], inReview)?.uuid,
    ).toBe(held.uuid);
  });

  it('is none on a withdrawn proposal', () => {
    expect(
      applicantCurrentStep([held], { ...inReview, state: 'canceled' }),
    ).toBeUndefined();
  });
});
