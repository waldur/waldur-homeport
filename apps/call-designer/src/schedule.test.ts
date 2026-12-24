import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import {
  decisionLateness,
  decisionStepKey,
  defaultRoundIndex,
  durationStages,
  parseDuration,
  plannedDays,
} from './schedule';
import { CALL_STEPS, describeCall, SPRING, WINTER } from './schedule.fixture';

describe('durationStages', () => {
  it('lists the enabled evaluation steps stage by stage', () => {
    const stages = durationStages(describeCall(), CALL_STEPS);
    expect(stages.map((stage) => stage.rows.map((row) => row.key))).toEqual([
      ['check'],
      ['technical', 'scientific'],
      ['decision'],
    ]);
    // A stage takes its longest step's time.
    expect(stages.map((stage) => stage.days)).toEqual([5, 10, 7]);
    expect(plannedDays(stages)).toBe(22);
  });

  it('marks the longest step of a stage and a conditional one', () => {
    const [, assessments] = durationStages(describeCall(), CALL_STEPS);
    expect(assessments.rows.map((row) => row.critical)).toEqual([true, false]);
    expect(assessments.rows.map((row) => row.conditional)).toEqual([
      false,
      true,
    ]);
  });

  it('names the rounds that set a step date themselves', () => {
    const stages = durationStages(describeCall(), CALL_STEPS);
    const technical = stages[1].rows[0];
    expect(technical.uuid).toBe('uuid-technical');
    expect(technical.overrides).toEqual([
      { roundUuid: 'winter', roundName: 'Winter', source: 'round_duration' },
    ]);
    expect(stages[0].rows[0].overrides).toEqual([]);
  });
});

describe('parseDuration', () => {
  it('takes whole days from 0, or nothing', () => {
    expect(parseDuration(' 12 ')).toBe(12);
    expect(parseDuration('0')).toBe(0);
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('1.5')).toBeUndefined();
    expect(parseDuration('-3')).toBeUndefined();
    expect(parseDuration('40000')).toBeUndefined();
  });
});

describe('decisionLateness', () => {
  const key = decisionStepKey(describeCall());

  it('counts working days past the decision date, skipping days off', () => {
    expect(key).toBe('decision');
    // Due Tue 26 Jan, decision Fri 22 Jan: Sat and Sun are off.
    expect(decisionLateness(WINTER, key)).toEqual({
      dueAt: '2027-01-26T22:59:59Z',
      late: true,
      daysLate: 2,
    });
  });

  it('counts every day when the calendar counts calendar days', () => {
    const schedule = {
      ...WINTER,
      calendar: { ...WINTER.calendar, count_working_days: false },
    };
    expect(decisionLateness(schedule, key)?.daysLate).toBe(4);
  });

  it('is on time when due by the decision date', () => {
    const schedule = { ...WINTER, decision_date: '2027-01-27T00:00:00Z' };
    expect(decisionLateness(schedule, key)).toMatchObject({
      late: false,
      daysLate: 0,
    });
  });

  it('is late, as the backend says, when due later on the decision day', () => {
    // Decided at noon; the step is due at the day's end.
    const schedule = { ...WINTER, decision_date: '2027-01-26T12:00:00Z' };
    expect(decisionLateness(schedule, key)).toMatchObject({
      late: true,
      daysLate: 0,
    });
  });

  it('says nothing without a decision date', () => {
    expect(decisionLateness(SPRING, key)).toBeUndefined();
  });
});

describe('defaultRoundIndex', () => {
  it('opens on the next round to decide, else the last one', () => {
    const now = DateTime.fromISO('2027-01-01T00:00:00Z');
    expect(defaultRoundIndex([SPRING, WINTER], now)).toBe(1);
    expect(
      defaultRoundIndex([WINTER, SPRING], DateTime.fromISO('2027-06-01')),
    ).toBe(1);
    expect(defaultRoundIndex([], now)).toBe(0);
  });
});
