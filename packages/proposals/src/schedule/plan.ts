import { DateTime } from 'luxon';
import {
  ProposalRunPhaseEnum,
  RoundSchedule,
  RoundScheduleStep,
  WorkflowDescription,
  WorkflowDescriptionStep,
} from 'waldur-js-client';

/** A per-round step: drawn with a badge. Only present once the call can
 * have such steps; absent, nothing is drawn. */
export const isRoundScoped = (step: WorkflowDescriptionStep): boolean =>
  Boolean((step.extra as Record<string, unknown> | undefined)?.round_scoped);

/**
 * The planned timeline of a workflow, per round: each step's bar from its
 * planned start to its planned end in days from the start of evaluation,
 * against the round's time to decision. A call's round carries its own
 * schedule (its durations and fixed dates on the working calendar), which
 * the bars follow, with the round's days off shaded; a template's are
 * planned from the call's durations alone. The critical path is the
 * backend's, which the workflow checker reads too, so the two cannot
 * disagree on an overrun.
 */

export interface PlannedRow {
  key: string;
  name: string;
  start: number;
  end: number;
  conditional: boolean;
  critical: boolean;
  roundScoped: boolean;
  noDuration: boolean;
  /** Ends after the time to decision. */
  late: boolean;
  /** The round's schedule of the step, on a call's round. */
  scheduled?: RoundScheduleStep;
}

export interface DayOffBand {
  day: number;
  kind: string;
  name: string;
  date: string;
}

export interface RoundPlan {
  /** The round's name; null for a workflow without rounds. */
  name: string | null;
  /** A phase after the award: planned from the opening of its run. */
  phase?: ProposalRunPhaseEnum;
  /** Days before the project's end the phase is timed from. */
  projectEndOffsetDays?: number | null;
  /** Day 0: the round's cut-off; null for an open-ended round or none. */
  cutoff: string | null;
  openEnded: boolean;
  decisionDay: number | null;
  decisionSource: string | null;
  totalDays: number;
  /** Days the critical path runs past the time to decision. */
  overrunDays: number;
  rows: PlannedRow[];
  /** Day 0 as a date: the cut-off, or when the round's evaluation started. */
  anchor?: string | null;
  /** Days not worked, from day 0 on; a call's round only. */
  daysOff?: DayOffBand[];
  /** The round's schedule, which its bars follow; a call's round only. */
  schedule?: RoundSchedule;
  roundUuid?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days from ``anchor`` to ``value``, both ISO date-times. */
const daysBetween = (anchor: string, value: string) =>
  (DateTime.fromISO(value).toMillis() - DateTime.fromISO(anchor).toMillis()) /
  DAY_MS;

const roundTo = (value: number) => Math.round(value * 10) / 10;

/** The bars of a round from its own schedule: days from its anchor. */
const scheduledPlan = (
  description: WorkflowDescription,
  schedule: RoundSchedule,
  base: Pick<RoundPlan, 'name' | 'cutoff' | 'openEnded' | 'decisionSource'> & {
    roundUuid?: string | null;
  },
): RoundPlan => {
  const steps = new Map(description.steps.map((step) => [step.key, step]));
  const at = (value: string) => roundTo(daysBetween(schedule.anchor, value));
  const decisionDay = schedule.decision_date
    ? at(schedule.decision_date)
    : null;
  const totalDays = Math.max(0, at(schedule.end));
  const zone = schedule.calendar.timezone || 'UTC';
  return {
    ...base,
    anchor: schedule.anchor,
    decisionDay,
    decisionSource: schedule.decision_date_source || base.decisionSource,
    totalDays,
    overrunDays:
      decisionDay != null ? Math.max(0, Math.ceil(totalDays - decisionDay)) : 0,
    schedule,
    rows: schedule.steps.map((planned) => {
      const step = steps.get(planned.key);
      const start = Math.max(0, at(planned.start));
      const end = planned.due_at ? Math.max(start, at(planned.due_at)) : start;
      return {
        key: planned.key,
        name: planned.name || step?.name || planned.key,
        start,
        end,
        conditional: planned.conditional,
        critical: planned.critical,
        roundScoped: planned.round_scoped,
        noDuration: !planned.due_at,
        late: planned.warnings.includes('past_decision_date'),
        scheduled: planned,
      };
    }),
    daysOff: schedule.days_off.map((day) => ({
      day: roundTo(
        (DateTime.fromISO(day.date, { zone }).toMillis() -
          DateTime.fromISO(schedule.anchor).toMillis()) /
          DAY_MS,
      ),
      kind: day.kind,
      name: day.name,
      date: day.date,
    })),
  };
};

type PlannedStep = WorkflowDescription['schedule']['steps'][number];

const rowsFor = (
  description: WorkflowDescription,
  decisionDay: number | null,
  plannedSteps: PlannedStep[] = description.schedule.steps ?? [],
): PlannedRow[] => {
  const steps = new Map(description.steps.map((step) => [step.key, step]));
  return plannedSteps.map((planned) => {
    const step = steps.get(planned.key);
    return {
      key: planned.key,
      name: step?.name ?? planned.key,
      start: planned.start_day,
      end: planned.end_day,
      conditional: planned.conditional,
      critical: planned.critical,
      roundScoped: step ? isRoundScoped(step) : false,
      noDuration: planned.end_day === planned.start_day,
      late: decisionDay != null && planned.end_day > decisionDay,
    };
  });
};

const plan = (
  description: WorkflowDescription,
  base: Omit<RoundPlan, 'rows' | 'totalDays' | 'overrunDays'>,
): RoundPlan => {
  const totalDays = description.schedule.total_days;
  return {
    ...base,
    totalDays,
    overrunDays:
      base.decisionDay != null ? Math.max(0, totalDays - base.decisionDay) : 0,
    rows: rowsFor(description, base.decisionDay),
  };
};

export const roundPlans = (description: WorkflowDescription): RoundPlan[] => {
  const rounds = description.call.rounds;
  if (!rounds.length) {
    const target = description.call.target_decision_days ?? null;
    return [
      plan(description, {
        name: null,
        cutoff: null,
        openEnded: false,
        decisionDay: target,
        decisionSource: target != null ? 'target_decision_days' : null,
      }),
    ];
  }
  return rounds.map((round) =>
    round.schedule
      ? scheduledPlan(description, round.schedule, {
          name: round.name ?? null,
          cutoff: round.cutoff_time,
          openEnded: round.open_ended,
          decisionSource: round.time_to_decision_source,
          roundUuid: round.uuid ?? null,
        })
      : plan(description, {
          name: round.name ?? null,
          cutoff: round.cutoff_time,
          openEnded: round.open_ended,
          decisionDay: round.time_to_decision_days,
          decisionSource: round.time_to_decision_source,
          roundUuid: round.uuid ?? null,
        }),
  );
};

/** Ticks along the day axis: a sensible step for the span shown. */
export const dayTicks = (span: number): number[] => {
  const step = span <= 21 ? 7 : span <= 90 ? 14 : span <= 180 ? 30 : 60;
  const ticks: number[] = [];
  for (let day = 0; day <= span; day += step) ticks.push(day);
  return ticks;
};

/**
 * The phases after the award -- extension requests and the final report --
 * each planned on its own from the opening of its run: they do not follow
 * the evaluation's schedule, and the decision date does not bound them.
 */
export const postAwardPlans = (description: WorkflowDescription): RoundPlan[] =>
  (description.schedule.post_award ?? []).map((phase) => ({
    name: null,
    phase: phase.phase as ProposalRunPhaseEnum,
    projectEndOffsetDays: phase.project_end_offset_days,
    cutoff: null,
    openEnded: false,
    decisionDay: null,
    decisionSource: null,
    totalDays: phase.total_days,
    overrunDays: 0,
    rows: rowsFor(description, null, phase.steps),
  }));
