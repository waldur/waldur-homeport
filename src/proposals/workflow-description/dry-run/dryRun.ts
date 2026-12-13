import { DateTime } from 'luxon';
import {
  DryRunActionRequest,
  DryRunCoverage,
  DryRunLogEntry,
  DryRunStepState,
  WorkflowDryRun,
  WorkflowDryRunParametersRequest,
} from 'waldur-js-client';

import { formatDate, formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';

/** Outcomes that end a workflow, or a contribution, negatively. */
const NEGATIVE = new Set(['declined', 'ineligible', 'infeasible', 'rejected']);

const isNegativeOutcome = (outcome: string) => NEGATIVE.has(outcome);

export interface ViewAs {
  role: string;
  offering?: number | null;
}

/**
 * The request a dry run sends: the whole path, every time. The backend
 * replays it from scratch, so nothing is kept between clicks and rewinding
 * is sending fewer actions.
 */
export const dryRunRequest = (
  actions: DryRunActionRequest[],
  offerings: string[] | null,
  viewAs: ViewAs | null,
  round: string | null = null,
): WorkflowDryRunParametersRequest => ({
  actions,
  ...(offerings ? { requested_offerings: offerings } : {}),
  ...(round ? { round } : {}),
  ...(viewAs
    ? {
        view_as: {
          role: viewAs.role,
          offering: viewAs.offering ?? null,
        },
      }
    : {}),
});

/**
 * The actions that lead to a log entry: those up to and including the one
 * that produced it. Entries made before any action (the submission) keep
 * none.
 */
export const actionsUpTo = (
  actions: DryRunActionRequest[],
  entry: Pick<DryRunLogEntry, 'action'>,
) => (entry.action === null ? [] : actions.slice(0, entry.action + 1));

/**
 * The actions before a step started: rewinding there shows the step about
 * to start, as the proposal stood when it did.
 */
export const actionsBeforeStep = (
  actions: DryRunActionRequest[],
  log: DryRunLogEntry[],
  stepKey: string,
) => {
  const started = log.find(
    (entry) => entry.kind === 'started' && entry.step === stepKey,
  );
  if (!started) return null;
  return actionsUpTo(actions, started);
};

/** Coverage over a session's runs: what each run tried, merged. */
export interface CoverageTotals {
  steps: string[];
  exercised: string[];
  outcomes: Record<string, { available: string[]; tried: string[] }>;
  contributionOutcomes: Record<
    string,
    { available: string[]; tried: string[] }
  >;
}

export const EMPTY_COVERAGE: CoverageTotals = {
  steps: [],
  exercised: [],
  outcomes: {},
  contributionOutcomes: {},
};

const union = (a: string[], b: string[]) => Array.from(new Set([...a, ...b]));

const mergeOutcomes = (
  totals: CoverageTotals['outcomes'],
  run: DryRunCoverage['outcomes'],
) => {
  const merged = { ...totals };
  Object.entries(run).forEach(([key, value]) => {
    merged[key] = {
      available: value.available,
      tried: union(merged[key]?.tried ?? [], value.tried),
    };
  });
  return merged;
};

export const mergeCoverage = (
  totals: CoverageTotals,
  run: DryRunCoverage,
): CoverageTotals => ({
  steps: run.steps,
  exercised: union(totals.exercised, run.exercised),
  outcomes: mergeOutcomes(totals.outcomes, run.outcomes),
  contributionOutcomes: mergeOutcomes(
    totals.contributionOutcomes,
    run.contribution_outcomes,
  ),
});

/** What a session has not tried yet, as "Step = outcome" pairs. */
export const untried = (
  totals: CoverageTotals,
  names: Record<string, string>,
) =>
  Object.entries(totals.outcomes).flatMap(([key, value]) =>
    value.available
      .filter((outcome) => !value.tried.includes(outcome))
      .map((outcome) => `${names[key] ?? key} = ${outcome}`),
  );

export const coverageCounts = (totals: CoverageTotals) => {
  const outcomes = Object.values(totals.outcomes);
  return {
    steps: totals.steps.length,
    exercised: totals.exercised.filter((key) => totals.steps.includes(key))
      .length,
    outcomes: outcomes.reduce((sum, v) => sum + v.available.length, 0),
    outcomesTried: outcomes.reduce(
      (sum, v) => sum + v.tried.filter((o) => v.available.includes(o)).length,
      0,
    ),
  };
};

/** Proposal states after which a step not yet started never will. */
const ENDED = ['rejected', 'canceled'];

/**
 * Whether a step will never run: the proposal ended before it started --
 * rejected or cancelled, or accepted with the step of the evaluation still
 * waiting. Steps after the award run again with every request, so they are
 * never out of reach.
 */
const isNotReached = (
  step: Pick<DryRunStepState, 'status' | 'phase'>,
  proposalState: string,
) =>
  step.status === 'pending' &&
  (ENDED.includes(proposalState) ||
    (proposalState === 'accepted' && step.phase === 'evaluation'));

export const stepStatusLabel = (
  step: DryRunStepState,
  proposalState: string,
) => {
  if (step.automatic) return translate('Decided automatically');
  if (isNotReached(step, proposalState)) return translate('Not reached');
  switch (step.status) {
    case 'active':
      return step.changes_requested
        ? translate('Waiting on the applicant')
        : translate('Active');
    case 'completed':
      return translate('Completed');
    case 'skipped':
      return step.skipped_reason === 'condition'
        ? translate('Skipped by condition')
        : translate('Disabled');
    case 'expired':
      return translate('Lapsed');
    case 'withdrawn':
      return translate('Withdrawn');
    default:
      return translate('Pending');
  }
};

export const stepStatusVariant = (step: DryRunStepState) => {
  switch (step.status) {
    case 'active':
      return 'primary' as const;
    case 'completed':
      return step.outcome && isNegativeOutcome(step.outcome)
        ? ('danger' as const)
        : ('success' as const);
    case 'expired':
    case 'withdrawn':
      return 'warning' as const;
    default:
      return 'neutral' as const;
  }
};

/** Where a step after the award runs: which extension request, or the
 * final report; null for a step of the evaluation. */
export const stepRunLabel = (
  step: Pick<DryRunStepState, 'phase' | 'run'>,
): string | null => {
  if (step.phase === 'extension') {
    return translate('Extension request {number}', { number: step.run ?? 1 });
  }
  if (step.phase === 'closing') return translate('Final report');
  return null;
};

/** A step's row: a step after the award runs again in every run. */
export const stepRowKey = (step: Pick<DryRunStepState, 'key' | 'run'>) =>
  step.run ? `${step.key}#${step.run}` : step.key;

/** "Day 3", "Days 3–8": where a step sits in simulated time. */
export const stepDays = (step: DryRunStepState) => {
  if (step.started_day === null) return '';
  const end = step.ended_day ?? step.deadline_day;
  if (end === null || end === step.started_day) {
    return translate('Day {day}', { day: step.started_day });
  }
  return translate('Days {start}–{end}', {
    start: step.started_day,
    end,
  });
};

type RunCalendar = Pick<WorkflowDryRun, 'started_at' | 'timezone'>;

const inCalendar = (instant: string, run: RunCalendar) =>
  DateTime.fromISO(instant, { setZone: true }).setZone(run.timezone || 'UTC');

/** The date day `day` of the run falls on, read in the calendar's time
 * zone, as the backend counts the days. */
export const runDate = (run: RunCalendar, day: number) =>
  run.started_at
    ? formatDate(
        inCalendar(run.started_at, run).startOf('day').plus({ days: day }),
      )
    : null;

/** "18 · 11 Jan 2027": a day of the run and its date. */
export const runDayLabel = (run: RunCalendar, day: number) =>
  [String(day), runDate(run, day)].filter(Boolean).join(' · ');

/** Where a step's deadline comes from, in words. */
export const deadlineSourceLabel = (source: string | null | undefined) => {
  if (source === 'fixed') return translate("the round's fixed due date");
  if (source === 'round_duration') return translate("the round's duration");
  if (source === 'call') return translate("the call's duration");
  return null;
};

/** "Day 18 · 11 Jan 2027, 23:59 · 10 working days, the call's duration":
 * when a running step is due, and why. */
export const deadlineSummary = (
  step: Pick<
    DryRunStepState,
    'deadline_day' | 'deadline' | 'deadline_source' | 'duration_in_days'
  >,
  run: RunCalendar & Pick<WorkflowDryRun, 'working_days'>,
) => {
  if (step.deadline_day == null || !step.deadline) return null;
  const length =
    step.deadline_source === 'fixed' || !step.duration_in_days
      ? null
      : run.working_days
        ? step.duration_in_days === 1
          ? translate('1 working day')
          : translate('{count} working days', { count: step.duration_in_days })
        : step.duration_in_days === 1
          ? translate('1 day')
          : translate('{count} days', { count: step.duration_in_days });
  return [
    translate('Day {day}', { day: step.deadline_day }),
    formatDateTime(inCalendar(step.deadline, run)),
    [length, deadlineSourceLabel(step.deadline_source)]
      .filter(Boolean)
      .join(', '),
  ]
    .filter(Boolean)
    .join(' · ');
};

/** What the run's days are: day 0, and which days its deadlines count. */
export const runCalendarNote = (
  run: RunCalendar & Pick<WorkflowDryRun, 'working_days' | 'round'>,
) => {
  const start = run.started_at
    ? translate('Day 0 is {date}, when evaluation starts.', {
        date: runDate(run, 0),
      })
    : null;
  const days = run.working_days
    ? translate(
        "Deadlines count working days on the organization's calendar, in {timezone}.",
        { timezone: run.timezone },
      )
    : translate('Deadlines count calendar days.');
  const round = run.round
    ? translate('Durations and fixed due dates follow the round {name}.', {
        name: run.round.name,
      })
    : null;
  return [start, days, round].filter(Boolean).join(' ');
};
