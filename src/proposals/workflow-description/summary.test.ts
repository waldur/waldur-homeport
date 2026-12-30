import { describe, expect, it } from 'vitest';
import { ProposalWorkflowStepInstance } from 'waldur-js-client';

import {
  notificationMatrixExportFields,
  notificationMatrixExportRows,
  notificationMatrixRows,
} from 'waldur-proposals';

import { getApplicantTimeline } from '@/proposals/proposal/applicantTimeline';

import fixture from './applicantLabels.fixture.json';
import { DESCRIPTION } from './description.fixture';
import { roleMatrixExportFields, roleMatrixExportRows } from './matrixExport';
import {
  applicantLabelKind,
  applicantLabelText,
  conditionText,
  formatStepSummary,
  fromDescription,
} from './summary';

const described = (key: string) =>
  fromDescription(
    DESCRIPTION.steps.find((step) => step.key === key)!,
    DESCRIPTION,
  );

describe('automatic decision summary', () => {
  const decision = {
    ...DESCRIPTION.steps[0],
    is_allocation_decision: true,
    decides_automatically: true,
  };

  it('says when the decision relies on the provider fulfilling each order', () => {
    const sentence = formatStepSummary(
      fromDescription(
        { ...decision, automatic_decision_guard: 'provider_fulfilment' },
        DESCRIPTION,
      ),
    );
    expect(sentence).toContain('decided automatically by the system');
    expect(sentence).toContain('relying on the provider fulfilling each order');
  });

  it('says nothing more for a decision guarded by an earlier step', () => {
    const sentence = formatStepSummary(
      fromDescription(
        { ...decision, automatic_decision_guard: 'earlier_step' },
        DESCRIPTION,
      ),
    );
    expect(sentence).not.toContain('provider fulfilling');
  });
});

describe('the priority of evaluation tracks', () => {
  const summary = (
    priorities: (number | undefined)[],
    isDecision = true,
  ): string => {
    const steps = DESCRIPTION.steps.map((step, index) => ({
      ...step,
      evaluation_tracks:
        index === 0
          ? priorities.map((priority, i) => ({
              key: `t${i}`,
              name: ['Standard', 'Resubmission', 'EU funding'][i],
              priority,
            }))
          : [],
      is_allocation_decision: index === 1 && isDecision,
    }));
    return formatStepSummary(
      fromDescription(steps[1], { ...DESCRIPTION, steps }),
    );
  };

  it.each([
    [[undefined, undefined, 1], 'proposals on EU funding come first'],
    [[undefined, 1, 1], 'proposals on Resubmission / EU funding come first'],
    [[3, 2, 1], 'proposals on EU funding, then Resubmission come first'],
  ])('says which go first, for %j', (priorities, text) => {
    expect(summary(priorities)).toContain(text);
  });

  it('says nothing without a difference, or on another step', () => {
    expect(summary([undefined, undefined])).not.toContain('come first');
    expect(summary([1, 1])).not.toContain('come first');
    expect(summary([undefined, 1], false)).not.toContain('come first');
  });
});

describe('a step shown at results publication', () => {
  const summary = (applicant: object, overrides = {}) =>
    formatStepSummary(
      fromDescription(
        {
          ...DESCRIPTION.steps[0],
          release_to_applicant: false,
          ...overrides,
          applicant: {
            ...DESCRIPTION.steps[0].applicant,
            visibility_timing: 'at_results_publication',
            ...applicant,
          },
        },
        DESCRIPTION,
      ),
    );
  const NOTE =
    'the applicant learns how it ended only when the results are published';

  it('says so where the applicant sees the step or its report', () => {
    expect(summary({ visible: true })).toContain(NOTE);
    expect(
      summary({ visible: false }, { release_to_applicant: true }),
    ).toContain(NOTE);
  });

  it('says nothing more of a step hidden from the applicant', () => {
    expect(summary({ visible: false })).not.toContain(NOTE);
    expect(
      summary({ visible: true, visibility_timing: 'on_completion' }),
    ).not.toContain(NOTE);
  });
});

describe('applicant labels', () => {
  // The backend's description derives the same labels from the same cases
  // (waldur-mastermind proposal/tests/applicant_labels.json).
  it.each(fixture.cases)(
    '$label for $step.name',
    ({ step, label_kind, label }) => {
      expect(applicantLabelKind(step)).toBe(label_kind);
      expect(
        applicantLabelText(
          label_kind,
          step.name,
          step.status_labels?.applicant?.active,
        ),
      ).toBe(label);
    },
  );

  it.each(fixture.cases)(
    "matches the applicant's tracker for $step.name",
    ({ step, label_kind, label }) => {
      const [shown] = getApplicantTimeline([
        {
          uuid: 'step',
          step: 'step',
          step_name: step.name,
          status: 'active',
          stage: 0,
          ...step,
          // What the backend sends the applicant for the step while active.
          status_label: label_kind === 'configured' ? label : null,
        } as unknown as ProposalWorkflowStepInstance,
      ]);
      expect(shown.status_label ?? shown.step_name).toBe(label);
    },
  );
});

describe('step summary', () => {
  it('says who completes a lead-only step and what it reads', () => {
    const sentence = formatStepSummary(described('report'));
    expect(sentence).toMatch(
      /^Consolidated report: completed by the lead Rapporteur/,
    );
    expect(sentence).toContain('reads Technical assessment');
    expect(sentence).toContain(
      "hidden from applicants (they see 'Internal check')",
    );
    expect(sentence).toContain('its report can be released to the applicant');
    expect(sentence).toContain('emails the lead Rapporteur when it starts');
  });

  it('names the steps of a parallel stage and delegation', () => {
    const sentence = formatStepSummary(described('technical'));
    expect(sentence).toContain('runs alongside Rapporteur assignment');
    expect(sentence).toContain(
      "slots can be handed on within the offering's team",
    );
    expect(sentence).toContain('due 21 days after it starts');
    expect(formatStepSummary(described('assignment'))).toContain(
      'assigns Rapporteur',
    );
  });

  it('marks a disabled step', () => {
    expect(
      formatStepSummary({ ...described('assignment'), enabled: false }),
    ).toMatch(/Disabled: proposals skip it\.$/);
  });
});

describe('role matrix export', () => {
  it('has one row per step and role', () => {
    const data = roleMatrixExportRows(DESCRIPTION.steps, DESCRIPTION);
    expect(roleMatrixExportFields()).toHaveLength(10);
    expect(data).toHaveLength(
      DESCRIPTION.steps.length * DESCRIPTION.actors.length,
    );
    const applicantReport = data.find(
      (row) => row[0] === 'Consolidated report' && row[2] === 'Applicant',
    )!;
    expect(applicantReport[4]).toBe('Yes');
    expect(applicantReport[9]).toBe('Internal check');
  });

  it('keeps to the roles shown', () => {
    const data = roleMatrixExportRows(DESCRIPTION.steps, DESCRIPTION, [
      'applicant',
    ]);
    expect(data).toHaveLength(DESCRIPTION.steps.length);
    expect(new Set(data.map((row) => row[2]))).toEqual(new Set(['Applicant']));
  });
});

describe('notification matrix export', () => {
  const rules = DESCRIPTION.steps.flatMap((step) => step.notifications);
  const exportOf = (description = DESCRIPTION, hideDisabled = false) =>
    notificationMatrixExportRows(
      notificationMatrixRows(description, hideDisabled),
    );

  it('has one row per notification rule', () => {
    const data = exportOf();
    expect(notificationMatrixExportFields()).toHaveLength(8);
    expect(rules.length).toBeGreaterThan(0);
    expect(data).toHaveLength(rules.length);
    expect(data.filter((row) => row[5] === 'Yes')).toHaveLength(
      rules.filter((rule) => rule.enabled).length,
    );
  });

  it("leaves out a disabled step's rules only when asked to", () => {
    const description = {
      ...DESCRIPTION,
      steps: DESCRIPTION.steps.map((step) =>
        step.notifications.length ? { ...step, enabled: false } : step,
      ),
    };
    expect(exportOf(description)).toHaveLength(rules.length);
    expect(exportOf(description, true)).toHaveLength(0);
  });
});

describe('run conditions in a few words', () => {
  it('names the outcomes, or how far apart the scores must lie', () => {
    expect(
      conditionText({ stepName: 'Technical', outcomes: ['feasible'] }),
    ).toBe('Technical = Feasible');
    expect(
      conditionText({
        stepName: 'Expert evaluation',
        outcomes: [],
        scoreSpreadAbove: 1,
      }),
    ).toBe('Expert evaluation scores differ by more than 1');
    expect(
      conditionText({
        stepName: 'Administrative check',
        trackNames: ['Standard', 'Resubmission'],
      }),
    ).toBe('Administrative check track = Standard / Resubmission');
  });
});
