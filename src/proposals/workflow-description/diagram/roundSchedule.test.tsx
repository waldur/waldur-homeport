import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RoundSchedule, WorkflowDescription } from 'waldur-js-client';

import { scheduleBody } from '@/proposals/round/schedule/RoundStepScheduleDialog';
import { renderWithProviders } from '@/test/harness';

import { DESCRIPTION } from '../description.fixture';

import { roundPlans } from './schedule';
import { WorkflowGantt } from './WorkflowGantt';

// A round evaluated from Thu 24 Dec 2026 on Luxembourg's working calendar:
// the check, due after five working days, has a duration of its own in this
// round; the report's fixed date fell on a Saturday and moved to Monday,
// after the decision.
const SCHEDULE = {
  round_uuid: 'r1',
  round_name: 'Winter',
  anchor: '2026-12-24T09:00:00Z',
  anchor_source: 'cutoff',
  decision_date: '2027-01-12T00:00:00Z',
  decision_date_source: 'allocation_date',
  end: '2027-01-18T22:59:59Z',
  calendar: {
    count_working_days: true,
    timezone: 'Europe/Luxembourg',
    weekend_days: [5, 6],
    holiday_country: 'LU',
    holiday_subdivision: '',
  },
  steps: [
    {
      step_uuid: 's1',
      key: 'technical',
      name: 'Technical assessment',
      kind: 'assessment',
      round_scoped: false,
      stage: 0,
      start: '2026-12-24T09:00:00Z',
      due_at: '2027-01-04T22:59:59Z',
      source: 'round_duration',
      duration_in_days: 5,
      call_duration_in_days: 10,
      round_duration_in_days: 5,
      fixed_due_at: null,
      warnings: [],
      conditional: false,
      critical: true,
      proposals_at_step: 0,
      pending_changes: [],
    },
    {
      step_uuid: 's2',
      key: 'report',
      name: 'Consolidated report',
      kind: 'decision',
      round_scoped: false,
      stage: 1,
      start: '2027-01-04T23:00:00Z',
      due_at: '2027-01-18T22:59:59Z',
      source: 'fixed',
      duration_in_days: 10,
      call_duration_in_days: 10,
      round_duration_in_days: null,
      fixed_due_at: '2027-01-16T12:00:00Z',
      warnings: ['non_working_day', 'past_decision_date'],
      conditional: false,
      critical: true,
      proposals_at_step: 0,
      pending_changes: [],
    },
  ],
  stages: [],
  critical_path: ['technical', 'report'],
  days_off: [
    { date: '2026-12-25', kind: 'public_holiday', name: 'Christmas Day' },
    { date: '2026-12-26', kind: 'public_holiday', name: "Saint Stephen's Day" },
    { date: '2026-12-27', kind: 'weekend', name: 'Sunday' },
  ],
  pending_changes_count: 0,
} as unknown as RoundSchedule;

const description = {
  ...DESCRIPTION,
  call: {
    ...DESCRIPTION.call,
    rounds: [
      {
        uuid: 'r1',
        name: 'Winter',
        start_time: null,
        cutoff_time: '2026-12-24T09:00:00Z',
        allocation_date: '2027-01-12T00:00:00Z',
        open_ended: false,
        review_duration_in_days: null,
        time_to_decision_days: 18,
        time_to_decision_source: 'allocation_date',
        schedule: SCHEDULE,
      },
    ],
  },
} as unknown as WorkflowDescription;

describe('A round planned on its own schedule', () => {
  it('draws the bars from the round schedule, not the call durations', () => {
    const [plan] = roundPlans(description);
    expect(plan.roundUuid).toBe('r1');
    expect(plan.anchor).toBe(SCHEDULE.anchor);
    const [technical, report] = plan.rows;
    // 24 Dec 09:00 UTC to 4 Jan 22:59 UTC: eleven and a half days.
    expect(technical.start).toBe(0);
    expect(technical.end).toBeCloseTo(11.6, 1);
    expect(technical.scheduled.source).toBe('round_duration');
    expect(report.late).toBe(true);
    expect(report.scheduled.source).toBe('fixed');
    expect(plan.overrunDays).toBeGreaterThan(0);
  });

  it('shades the days off from the anchor on', () => {
    const [plan] = roundPlans(description);
    expect(plan.daysOff.map((off) => [off.date, off.kind])).toEqual([
      ['2026-12-25', 'public_holiday'],
      ['2026-12-26', 'public_holiday'],
      ['2026-12-27', 'weekend'],
    ]);
    // Midnight in Luxembourg is 23:00 UTC the day before: 14 hours after
    // the 09:00 UTC anchor.
    expect(plan.daysOff[0].day).toBeCloseTo(0.6, 1);
    renderWithProviders(<WorkflowGantt plan={plan} />);
    expect(screen.getAllByTestId('gantt-day-off')).toHaveLength(3);
    expect(screen.getByTestId('workflow-gantt-text')).toHaveTextContent(
      'Christmas Day',
    );
  });

  it('marks overrides and warnings on the bars and in the text', () => {
    const [plan] = roundPlans(description);
    renderWithProviders(<WorkflowGantt plan={plan} />);
    expect(screen.getByTestId('gantt-row-technical')).toHaveAttribute(
      'data-source',
      'round_duration',
    );
    expect(screen.getByTestId('gantt-row-report')).toHaveAttribute(
      'data-late',
      'true',
    );
    expect(screen.getAllByTestId('gantt-warning')).toHaveLength(1);
    const items = within(
      screen.getByTestId('workflow-gantt-text'),
    ).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent("Round's duration");
    expect(items[1]).toHaveTextContent('Fixed date');
    expect(items[1]).toHaveTextContent('moved to the next working day');
  });

  it('opens a step from its bar for those who may change it', async () => {
    const user = userEvent.setup();
    const [plan] = roundPlans(description);
    const onEditRow = vi.fn();
    renderWithProviders(<WorkflowGantt plan={plan} onEditRow={onEditRow} />);
    await user.click(
      screen.getByRole('button', {
        name: 'Change the schedule of Technical assessment',
      }),
    );
    screen
      .getByRole('button', {
        name: 'Change the schedule of Consolidated report',
      })
      .focus();
    await user.keyboard('{Enter}');
    expect(onEditRow.mock.calls.map(([row]) => row.key)).toEqual([
      'technical',
      'report',
    ]);
  });

  it('keeps every date on the axis inside the drawing', () => {
    const [plan] = roundPlans(description);
    renderWithProviders(<WorkflowGantt plan={plan} />);
    const svg = screen.getByRole('img', { name: 'Planned timeline' });
    const width = Number(svg.getAttribute('viewBox').split(' ')[2]);
    const labels = screen.getAllByTestId('gantt-tick-label');
    for (const label of labels) {
      const x = Number(label.getAttribute('x'));
      const right =
        label.getAttribute('text-anchor') === 'end'
          ? x
          : x + label.textContent.length * 6.6;
      expect(right).toBeLessThanOrEqual(width);
    }
    // The last date ends at its line rather than running past the edge.
    expect(labels[labels.length - 1]).toHaveAttribute('text-anchor', 'end');
  });

  it('is read-only for everyone else', () => {
    const [plan] = roundPlans(description);
    renderWithProviders(<WorkflowGantt plan={plan} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('scheduleBody', () => {
  it('sends what the chosen source needs, clearing the rest', () => {
    expect(scheduleBody({ source: 'call' })).toEqual({
      due_at: null,
      duration_in_days: null,
    });
    expect(
      scheduleBody({ source: 'round_duration', duration_in_days: '7' }),
    ).toEqual({ due_at: null, duration_in_days: 7 });
    expect(
      scheduleBody({
        source: 'fixed',
        due_at: new Date('2027-03-01T12:00:00Z'),
      }),
    ).toEqual({ due_at: '2027-03-01T12:00:00.000Z' });
  });
});
