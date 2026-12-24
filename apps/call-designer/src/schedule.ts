import { DateTime } from 'luxon';
import {
  CallWorkflowStep,
  DayOff,
  RoundSchedule,
  RoundScheduleStep,
  WorkflowDescription,
} from 'waldur-js-client';

/** A round that sets a step's date itself, instead of the call's duration. */
interface RoundOverride {
  roundUuid: string;
  roundName: string;
  source: 'round_duration' | 'fixed';
}

/** One step of the evaluation, as the durations table shows it. */
export interface DurationRow {
  key: string;
  /** Null for a step the description names but the call's list lacks. */
  uuid: string | null;
  name: string;
  duration: number | null;
  /** The longest step of its stage, which ends the stage. */
  critical: boolean;
  /** Runs only on some proposals; planned as if taken. */
  conditional: boolean;
  /** The rounds that set this step's date themselves. */
  overrides: RoundOverride[];
}

export interface DurationStage {
  stage: number;
  rows: DurationRow[];
  /** The days the stage takes: its longest step's. */
  days: number;
}

const isOverride = (
  source: RoundScheduleStep['source'],
): source is RoundOverride['source'] =>
  source === 'round_duration' || source === 'fixed';

/** Which rounds set each step's date themselves, by step key. */
const roundOverrides = (
  description: WorkflowDescription,
): Map<string, RoundOverride[]> => {
  const overrides = new Map<string, RoundOverride[]>();
  for (const round of description.call.rounds) {
    const schedule = round.schedule;
    if (!schedule) {
      continue;
    }
    for (const step of schedule.steps) {
      if (!isOverride(step.source)) {
        continue;
      }
      const list = overrides.get(step.key) ?? [];
      list.push({
        roundUuid: schedule.round_uuid,
        roundName: schedule.round_name || round.name || '',
        source: step.source,
      });
      overrides.set(step.key, list);
    }
  }
  return overrides;
};

/**
 * The enabled steps of the evaluation, stage by stage in the order they
 * run, with the duration each takes in every round that does not set its
 * own. The phases after the award are planned on their own and left out.
 */
export const durationStages = (
  description: WorkflowDescription,
  steps: Pick<CallWorkflowStep, 'uuid' | 'key'>[] = [],
): DurationStage[] => {
  const uuids = new Map(steps.map((step) => [step.key, step.uuid]));
  const planned = new Map(
    description.schedule.steps.map((step) => [step.key, step]),
  );
  const overrides = roundOverrides(description);
  const stages = new Map<number, DurationRow[]>();
  const ordered = description.steps
    .filter((step) => step.enabled && step.phase === 'evaluation')
    .map((step, index) => ({ step, index }))
    .sort(
      (a, b) =>
        a.step.stage - b.step.stage ||
        (a.step.order ?? 0) - (b.step.order ?? 0) ||
        a.index - b.index,
    );
  for (const { step } of ordered) {
    const plan = planned.get(step.key);
    const rows = stages.get(step.stage) ?? [];
    rows.push({
      key: step.key,
      uuid: uuids.get(step.key) ?? null,
      name: step.name || step.key,
      duration: step.duration_in_days,
      critical: plan?.critical ?? false,
      conditional: plan?.conditional ?? Boolean(step.run_condition),
      overrides: overrides.get(step.key) ?? [],
    });
    stages.set(step.stage, rows);
  }
  return [...stages.entries()]
    .sort(([a], [b]) => a - b)
    .map(([stage, rows]) => ({
      stage,
      rows,
      days: Math.max(0, ...rows.map((row) => row.duration ?? 0)),
    }));
};

/** Days the evaluation takes on the call's durations: its stages one after
 * another. */
export const plannedDays = (stages: DurationStage[]) =>
  stages.reduce((total, stage) => total + stage.days, 0);

/**
 * A duration as typed: a whole number of days from 0, or empty for none.
 * Undefined when it is not one.
 */
export const parseDuration = (value: string): number | null | undefined => {
  const text = value.trim();
  if (!text) {
    return null;
  }
  if (!/^\d+$/.test(text)) {
    return undefined;
  }
  const days = Number(text);
  // The largest the backend keeps.
  return days <= 32767 ? days : undefined;
};

/** The step whose outcome is the round's decision: the allocation step. */
export const decisionStepKey = (
  description: WorkflowDescription,
): string | undefined =>
  description.steps.find(
    (step) =>
      step.enabled &&
      step.phase === 'evaluation' &&
      step.is_allocation_decision,
  )?.key;

export interface DecisionLateness {
  /** The decision step's due date in the round, or the plan's end. */
  dueAt: string;
  /** Due after the decision's time, as the backend judges a step late. */
  late: boolean;
  /** How many days, working days when the calendar counts them, it is due
   * after the decision's day; 0 when on time or late on that same day. */
  daysLate: number;
}

const dayOf = (value: string, zone: string) =>
  DateTime.fromISO(value, { zone }).startOf('day');

/**
 * Whether the round's decision step is due after its decision date, and by
 * how many days. On a calendar that counts working days, the round's days
 * off in between are not counted. Undefined without a decision date.
 */
export const decisionLateness = (
  schedule: RoundSchedule,
  decisionKey: string | undefined,
): DecisionLateness | undefined => {
  if (!schedule.decision_date) {
    return undefined;
  }
  const step = decisionKey
    ? schedule.steps.find((item) => item.key === decisionKey)
    : undefined;
  const dueAt = step?.due_at || step?.start || schedule.end;
  // Late as the backend marks the step: due after the decision's very time.
  // A deadline ends at 23:59:59, so one on the decision's day is late too.
  if (
    DateTime.fromISO(dueAt).toMillis() <=
    DateTime.fromISO(schedule.decision_date).toMillis()
  ) {
    return { dueAt, late: false, daysLate: 0 };
  }
  const zone = schedule.calendar.timezone || 'UTC';
  const decision = dayOf(schedule.decision_date, zone);
  const due = dayOf(dueAt, zone);
  const daysOff = new Set(
    schedule.calendar.count_working_days
      ? schedule.days_off.map((day: DayOff) => day.date)
      : [],
  );
  let daysLate = 0;
  for (
    let day = decision.plus({ days: 1 });
    day <= due;
    day = day.plus({ days: 1 })
  ) {
    if (!daysOff.has(day.toISODate())) {
      daysLate += 1;
    }
  }
  return { dueAt, late: true, daysLate };
};

/**
 * The round to show first: the next one to decide, or else the last one
 * decided.
 */
export const defaultRoundIndex = (
  schedules: (RoundSchedule | null | undefined)[],
  now: DateTime = DateTime.now(),
) => {
  const upcoming = schedules
    .map((schedule, index) => ({ schedule, index }))
    .filter(
      ({ schedule }) =>
        schedule?.decision_date &&
        DateTime.fromISO(schedule.decision_date) >= now,
    )
    .sort(
      (a, b) =>
        DateTime.fromISO(a.schedule.decision_date).toMillis() -
        DateTime.fromISO(b.schedule.decision_date).toMillis(),
    );
  return upcoming.length
    ? upcoming[0].index
    : Math.max(0, schedules.length - 1);
};
