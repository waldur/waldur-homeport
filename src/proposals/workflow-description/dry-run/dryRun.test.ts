import { describe, expect, it } from 'vitest';

import {
  actionsBeforeStep,
  actionsUpTo,
  coverageCounts,
  deadlineSummary,
  dryRunRequest,
  EMPTY_COVERAGE,
  mergeCoverage,
  runCalendarNote,
  runDate,
  runDayLabel,
  stepRowKey,
  stepRunLabel,
  stepStatusLabel,
  untried,
} from './dryRun';

const actions = [
  { step: 'check', outcome: 'eligible' },
  { step: 'assessment', outcome: 'feasible' },
  { step: 'decision', outcome: 'approved' },
];

const entry = (action: number | null, kind = 'completed', step = 'check') =>
  ({ action, kind, step }) as any;

describe('dry run path', () => {
  it('sends the whole path and only what is chosen', () => {
    expect(dryRunRequest(actions, null, null)).toEqual({ actions });
    expect(dryRunRequest([], ['o1'], { role: 'applicant' })).toEqual({
      actions: [],
      requested_offerings: ['o1'],
      view_as: { role: 'applicant', offering: null },
    });
    expect(dryRunRequest([], null, null, 'r1')).toEqual({
      actions: [],
      round: 'r1',
    });
  });

  it('rewinds to a log entry: the actions that led to it', () => {
    expect(actionsUpTo(actions, entry(null))).toEqual([]);
    expect(actionsUpTo(actions, entry(0))).toEqual(actions.slice(0, 1));
    expect(actionsUpTo(actions, entry(2))).toEqual(actions);
  });

  it('rewinds to a step: as the proposal stood when it started', () => {
    const log = [
      entry(null, 'started', 'check'),
      entry(0, 'completed', 'check'),
      entry(0, 'started', 'assessment'),
    ];
    expect(actionsBeforeStep(actions, log, 'check')).toEqual([]);
    expect(actionsBeforeStep(actions, log, 'assessment')).toEqual(
      actions.slice(0, 1),
    );
    expect(actionsBeforeStep(actions, log, 'decision')).toBeNull();
  });
});

describe('coverage over a session', () => {
  const run = (tried: string[], exercised: string[]) =>
    ({
      steps: ['check', 'decision'],
      exercised,
      outcomes: {
        check: { available: ['eligible', 'ineligible'], tried },
        decision: { available: ['approved', 'declined'], tried: [] },
      },
      contribution_outcomes: {},
    }) as any;

  it('accumulates what each run tried', () => {
    const first = mergeCoverage(EMPTY_COVERAGE, run(['eligible'], ['check']));
    const second = mergeCoverage(first, run(['ineligible'], ['check']));
    expect(second.outcomes.check.tried).toEqual(['eligible', 'ineligible']);
    expect(coverageCounts(second)).toEqual({
      steps: 2,
      exercised: 1,
      outcomes: 4,
      outcomesTried: 2,
    });
    expect(untried(second, { decision: 'Decision' })).toEqual([
      'Decision = approved',
      'Decision = declined',
    ]);
  });
});

describe('steps after the award', () => {
  it('names the run a step belongs to and keeps each row apart', () => {
    expect(stepRunLabel({ phase: 'extension', run: 2 })).toBe(
      'Extension request 2',
    );
    expect(stepRunLabel({ phase: 'closing', run: 3 })).toBe('Final report');
    expect(stepRunLabel({ phase: 'evaluation', run: null })).toBeNull();
    expect(stepRowKey({ key: 'extension_request', run: 2 })).toBe(
      'extension_request#2',
    );
    expect(stepRowKey({ key: 'administrative_check', run: null })).toBe(
      'administrative_check',
    );
  });
});

describe('step status', () => {
  const step = (status: string, phase = 'evaluation') =>
    ({ status, phase, automatic: false }) as any;

  it('says a step the ended proposal never reaches is not reached', () => {
    expect(stepStatusLabel(step('pending'), 'rejected')).toBe('Not reached');
    expect(stepStatusLabel(step('pending'), 'canceled')).toBe('Not reached');
    expect(stepStatusLabel(step('pending'), 'accepted')).toBe('Not reached');
    // What the engine itself says of a step stays.
    expect(stepStatusLabel(step('withdrawn'), 'rejected')).toBe('Withdrawn');
    expect(stepStatusLabel(step('skipped'), 'rejected')).toBe('Disabled');
  });

  it('keeps a step still to come pending', () => {
    expect(stepStatusLabel(step('pending'), 'in_review')).toBe('Pending');
    // An accepted proposal may still ask for an extension.
    expect(stepStatusLabel(step('pending', 'extension'), 'accepted')).toBe(
      'Pending',
    );
  });
});

describe('days of the run', () => {
  const run = {
    started_at: '2026-12-24T09:00:00Z',
    timezone: 'Europe/Luxembourg',
    working_days: true,
    round: null,
  };

  it('dates a day in the calendar time zone', () => {
    expect(runDate(run, 0)).toBe('24 Dec 2026');
    expect(runDate(run, 18)).toBe('11 Jan 2027');
    // Late in the evening in UTC is already the next day in Luxembourg.
    expect(runDate({ ...run, started_at: '2026-12-24T23:30:00Z' }, 0)).toBe(
      '25 Dec 2026',
    );
    expect(runDayLabel(run, 18)).toBe('18 · 11 Jan 2027');
    expect(runDayLabel({ ...run, started_at: undefined } as any, 3)).toBe('3');
  });

  it('says when a step is due and why', () => {
    const step = {
      deadline_day: 18,
      deadline: '2027-01-11T22:59:59Z',
      deadline_source: 'call' as const,
      duration_in_days: 10,
    };
    expect(deadlineSummary(step, run)).toBe(
      "Day 18 · 11 Jan 2027, 23:59 · 10 working days, the call's duration",
    );
    expect(
      deadlineSummary(
        { ...step, deadline_source: 'round_duration', duration_in_days: 1 },
        { ...run, working_days: false },
      ),
    ).toBe("Day 18 · 11 Jan 2027, 23:59 · 1 day, the round's duration");
    expect(deadlineSummary({ ...step, deadline_source: 'fixed' }, run)).toBe(
      "Day 18 · 11 Jan 2027, 23:59 · the round's fixed due date",
    );
    expect(
      deadlineSummary({ ...step, deadline_day: null, deadline: null }, run),
    ).toBeNull();
  });

  it('names the round the run follows', () => {
    expect(
      runCalendarNote({
        ...run,
        working_days: false,
        round: { uuid: 'r1', name: 'Spring' },
      }),
    ).toBe(
      'Day 0 is 24 Dec 2026, when evaluation starts. Deadlines count calendar days. Durations and fixed due dates follow the round Spring.',
    );
  });
});
