import { RoundSchedule, WorkflowDescription } from 'waldur-js-client';

// Test data of the Schedule page: a call with a check, two assessments
// that run together and a decision, on a calendar that counts working days.

const descriptionStep = (
  key: string,
  name: string,
  stage: number,
  duration: number | null,
  extra: object = {},
) => ({
  key,
  name,
  stage,
  order: stage,
  enabled: true,
  phase: 'evaluation',
  duration_in_days: duration,
  run_condition: null,
  is_allocation_decision: false,
  extra: {},
  ...extra,
});

const scheduledStep = (
  key: string,
  name: string,
  stage: number,
  start: string,
  due_at: string | null,
  extra: object = {},
) => ({
  step_uuid: `uuid-${key}`,
  key,
  name,
  kind: 'review',
  round_scoped: false,
  stage,
  start,
  due_at,
  source: 'call',
  duration_in_days: 5,
  call_duration_in_days: 5,
  round_duration_in_days: null,
  fixed_due_at: null,
  warnings: [],
  conditional: false,
  critical: true,
  proposals_at_step: 0,
  pending_changes: [],
  ...extra,
});

/** Round "Winter": the technical assessment has a duration of its own, and
 * the decision is due two working days after the allocation date (a
 * weekend between). */
export const WINTER: RoundSchedule = {
  round_uuid: 'winter',
  round_name: 'Winter',
  anchor: '2027-01-04T09:00:00Z',
  anchor_source: 'cutoff',
  decision_date: '2027-01-22T12:00:00Z',
  decision_date_source: 'allocation_date',
  end: '2027-01-26T22:59:59Z',
  calendar: {
    count_working_days: true,
    timezone: 'UTC',
    weekend_days: [5, 6],
    holiday_country: '',
    holiday_subdivision: '',
  },
  steps: [
    scheduledStep(
      'check',
      'Administrative check',
      0,
      '2027-01-04T09:00:00Z',
      '2027-01-08T23:59:59Z',
    ),
    scheduledStep(
      'technical',
      'Technical assessment',
      1,
      '2027-01-09T00:00:00Z',
      '2027-01-15T23:59:59Z',
      {
        source: 'round_duration',
        duration_in_days: 5,
        round_duration_in_days: 5,
        call_duration_in_days: 10,
      },
    ),
    scheduledStep(
      'scientific',
      'Scientific assessment',
      1,
      '2027-01-09T00:00:00Z',
      '2027-01-14T23:59:59Z',
      { critical: false },
    ),
    scheduledStep(
      'decision',
      'Allocation decision',
      2,
      '2027-01-18T00:00:00Z',
      '2027-01-26T22:59:59Z',
      { warnings: ['past_decision_date'] },
    ),
  ],
  stages: [
    {
      stage: 0,
      steps: ['check'],
      start: '2027-01-04T09:00:00Z',
      end: '2027-01-08T23:59:59Z',
    },
    {
      stage: 1,
      steps: ['technical', 'scientific'],
      start: '2027-01-09T00:00:00Z',
      end: '2027-01-15T23:59:59Z',
    },
    {
      stage: 2,
      steps: ['decision'],
      start: '2027-01-18T00:00:00Z',
      end: '2027-01-26T22:59:59Z',
    },
  ],
  critical_path: ['check', 'technical', 'decision'],
  days_off: [
    { date: '2027-01-23', kind: 'weekend', name: 'Weekend' },
    { date: '2027-01-24', kind: 'weekend', name: 'Weekend' },
  ],
  pending_changes_count: 3,
} as unknown as RoundSchedule;

/** Round "Spring": nothing of its own, and no decision date yet. */
export const SPRING: RoundSchedule = {
  ...WINTER,
  round_uuid: 'spring',
  round_name: 'Spring',
  decision_date: null,
  decision_date_source: null,
  steps: WINTER.steps.map((step) => ({
    ...step,
    source: 'call',
    warnings: [],
  })),
  pending_changes_count: 0,
} as unknown as RoundSchedule;

const round = (schedule: RoundSchedule) => ({
  uuid: schedule.round_uuid,
  name: schedule.round_name,
  start_time: '2026-12-01T00:00:00Z',
  cutoff_time: schedule.anchor,
  allocation_date: schedule.decision_date,
  open_ended: false,
  review_duration_in_days: null,
  time_to_decision_days: 18,
  time_to_decision_source: schedule.decision_date_source,
  schedule,
});

export const describeCall = (
  rounds: RoundSchedule[] = [WINTER, SPRING],
): WorkflowDescription =>
  ({
    schema: 1,
    call: {
      name: 'Autumn call',
      state: 'active',
      template: null,
      settings: {},
      target_decision_days: 30,
      rounds: rounds.map(round),
      extra: {},
    },
    actors: [],
    steps: [
      descriptionStep('check', 'Administrative check', 0, 5),
      descriptionStep('technical', 'Technical assessment', 1, 10),
      descriptionStep('scientific', 'Scientific assessment', 1, 5, {
        run_condition: { step: 'check' },
      }),
      descriptionStep('decision', 'Allocation decision', 2, 7, {
        is_allocation_decision: true,
      }),
      descriptionStep('final', 'Final report', 3, 30, { phase: 'closing' }),
      descriptionStep('dormant', 'Dormant step', 2, 3, { enabled: false }),
    ],
    notifications: {},
    schedule: {
      stages: [],
      steps: [
        {
          key: 'check',
          stage: 0,
          start_day: 0,
          end_day: 5,
          conditional: false,
          critical: true,
        },
        {
          key: 'technical',
          stage: 1,
          start_day: 5,
          end_day: 15,
          conditional: false,
          critical: true,
        },
        {
          key: 'scientific',
          stage: 1,
          start_day: 5,
          end_day: 10,
          conditional: true,
          critical: false,
        },
        {
          key: 'decision',
          stage: 2,
          start_day: 15,
          end_day: 22,
          conditional: false,
          critical: true,
        },
      ],
      total_days: 22,
      critical_path: ['check', 'technical', 'decision'],
      steps_without_duration: [],
      post_award: [],
    },
    issues_structural: [],
  }) as unknown as WorkflowDescription;

export const CALL_STEPS = ['check', 'technical', 'scientific', 'decision'].map(
  (key, order) => ({ uuid: `uuid-${key}`, key, order }),
);
