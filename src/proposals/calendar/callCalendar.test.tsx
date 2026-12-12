import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CallCalendar,
  CallCalendarEvent,
  proposalCalendarFeedCreate,
  proposalCalendarFeedRetrieve,
  proposalCalendarFeedRevoke,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { CalendarFeedDialog } from './CalendarFeedDialog';
import { dayEntries, entryLabel, gridDays, localDay } from './callCalendar';
import { CallCalendarMonth } from './CallCalendarMonth';

const event = (values: Partial<CallCalendarEvent>): CallCalendarEvent =>
  ({
    uid: values.uid ?? 'e',
    kind: 'step',
    title: '',
    start: '2026-12-24T09:00:00Z',
    end: '2027-01-04T22:59:59Z',
    all_day: false,
    meeting: false,
    call_uuid: 'c',
    call_name: 'Call',
    round_uuid: 'r',
    round_name: 'Winter',
    step_uuid: 's',
    step_key: 'check',
    step_name: 'Check',
    source: 'call',
    warnings: [],
    ...values,
  }) as CallCalendarEvent;

// A round cut off on Thu 24 Dec 2026 at 10:00 in Luxembourg: its check is
// due at the end of Mon 4 Jan 2027 there (22:59:59 UTC), its panel meets
// from Tue 5 to Mon 18 Jan, and its decision is late.
const DATA = {
  start: '2026-11-30',
  end: '2027-01-03',
  calendar: {
    count_working_days: true,
    timezone: 'Europe/Luxembourg',
    weekend_days: [5, 6],
    holiday_country: 'LU',
    holiday_subdivision: '',
  },
  events: [
    event({
      uid: 'cutoff',
      kind: 'cutoff',
      title: 'Cut-off',
      start: '2026-12-24T09:00:00Z',
      end: '2026-12-24T09:00:00Z',
      step_uuid: null,
      step_key: '',
      step_name: '',
      source: null,
    }),
    event({
      uid: 'decision',
      kind: 'decision',
      start: '2026-12-31T12:00:00Z',
      end: '2026-12-31T12:00:00Z',
      step_name: '',
      warnings: [],
    }),
    event({
      uid: 'report',
      step_name: 'Report',
      end: '2026-12-30T22:59:59Z',
      warnings: ['past_decision_date'],
    }),
  ],
  days_off: [
    { date: '2026-12-25', kind: 'public_holiday', name: 'Christmas Day' },
    { date: '2026-12-26', kind: 'public_holiday', name: "Saint Stephen's Day" },
    { date: '2026-12-27', kind: 'weekend', name: 'Sunday' },
  ],
} as unknown as CallCalendar;

describe('the month grid', () => {
  it('draws whole weeks, Monday first', () => {
    const days = gridDays('2026-12');
    // 1 Dec 2026 is a Tuesday, 31 Dec a Thursday.
    expect(days[0]).toBe('2026-11-30');
    expect(days[days.length - 1]).toBe('2027-01-03');
    expect(days).toHaveLength(35);
  });

  it('puts an instant on its day in the call’s time zone', () => {
    // 22:59:59 UTC is 23:59:59 in Luxembourg: still the 4th.
    expect(localDay('2027-01-04T22:59:59Z', 'Europe/Luxembourg')).toBe(
      '2027-01-04',
    );
    // 23:30 UTC is already the 5th there.
    expect(localDay('2027-01-04T23:30:00Z', 'Europe/Luxembourg')).toBe(
      '2027-01-05',
    );
  });

  it('places a step on its due date and a meeting on each of its days', () => {
    const days = dayEntries(
      [
        event({ uid: 'check' }),
        event({
          uid: 'panel',
          meeting: true,
          all_day: true,
          step_name: 'Panel',
          start: '2027-01-04T23:00:00Z',
          end: '2027-01-07T22:59:59Z',
        }),
      ],
      'Europe/Luxembourg',
    );
    expect(days.get('2027-01-04').map((entry) => entry.role)).toEqual(['due']);
    expect(days.get('2026-12-24')).toBeUndefined();
    expect(
      ['2027-01-05', '2027-01-06', '2027-01-07'].map(
        (day) => days.get(day)?.[0].role,
      ),
    ).toEqual(['meeting', 'meeting', 'meeting']);
    expect(days.get('2027-01-08')).toBeUndefined();
    expect(entryLabel(days.get('2027-01-04')[0])).toBe('Check due');
  });
});

describe('CallCalendarMonth', () => {
  it('shades the days off and marks a late step', () => {
    renderWithProviders(
      <CallCalendarMonth data={DATA} month="2026-12" showRound={false} />,
    );
    const shaded = screen
      .getAllByTestId('calendar-day')
      .filter((day) => day.dataset.dayOff);
    expect(shaded.map((day) => day.dataset.date)).toEqual([
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
    expect(shaded[0]).toHaveAttribute('title', 'Christmas Day');

    const cutoff = screen
      .getAllByTestId('calendar-day')
      .find((day) => day.dataset.date === '2026-12-24');
    expect(within(cutoff).getByText('Cut-off')).toBeInTheDocument();

    const report = screen
      .getAllByTestId('calendar-entry')
      .find((entry) => entry.textContent.includes('Report due'));
    expect(report.textContent).toMatch(/^⚠/);
    expect(report).toHaveAttribute(
      'title',
      'Report due · Winter · After the decision date',
    );
  });

  it('says the dates in words', () => {
    renderWithProviders(
      <CallCalendarMonth data={DATA} month="2026-12" showRound={false} />,
    );
    const chart = screen.getByRole('img', { name: 'Calendar of the call' });
    const text = screen.getByTestId('call-calendar-text');
    expect(chart).toHaveAttribute('aria-describedby', text.id);
    expect(within(text).getAllByRole('listitem')).toHaveLength(3);
    expect(text).toHaveTextContent('Report, Winter: due');
    // In the call's time zone, as the grid: 09:00 UTC is 10:00 there.
    expect(text).toHaveTextContent('Cut-off, Winter: 24 Dec 2026, 10:00');
  });
});

describe('CalendarFeedDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
  });

  it('makes a first link without asking, and shows it once', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalCalendarFeedRetrieve).mockResolvedValue({
      data: { active: false, created: null, last_used_at: null },
    } as any);
    vi.mocked(proposalCalendarFeedCreate).mockResolvedValue({
      data: {
        url: 'https://example.com/api/proposal-calendar-feed/t.ics',
        created: '2026-12-12T10:00:00Z',
      },
    } as any);
    renderWithProviders(<CalendarFeedDialog />);
    await user.click(
      await screen.findByRole('button', { name: 'Make a link' }),
    );
    expect(vi.mocked(useModal().confirm)).not.toHaveBeenCalled();
    expect(await screen.findByLabelText('Calendar link')).toHaveValue(
      'https://example.com/api/proposal-calendar-feed/t.ics',
    );
  });

  it('asks before replacing a link, and shows the new one', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalCalendarFeedRetrieve).mockResolvedValue({
      data: {
        active: true,
        created: '2026-12-01T10:00:00Z',
        last_used_at: null,
      },
    } as any);
    vi.mocked(proposalCalendarFeedCreate).mockResolvedValue({
      data: {
        url: 'https://example.com/api/proposal-calendar-feed/new.ics',
        created: '2026-12-12T10:00:00Z',
      },
    } as any);
    renderWithProviders(<CalendarFeedDialog />);
    await user.click(
      await screen.findByRole('button', { name: 'Replace link' }),
    );
    expect(vi.mocked(useModal().confirm)).toHaveBeenCalled();
    expect(proposalCalendarFeedCreate).toHaveBeenCalled();
    expect(await screen.findByLabelText('Calendar link')).toHaveValue(
      'https://example.com/api/proposal-calendar-feed/new.ics',
    );
  });

  it('keeps a new link on screen when reloading the feed fails', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalCalendarFeedRetrieve)
      .mockResolvedValueOnce({
        data: { active: false, created: null, last_used_at: null },
      } as any)
      .mockRejectedValue(new Error('offline'));
    vi.mocked(proposalCalendarFeedCreate).mockResolvedValue({
      data: {
        url: 'https://example.com/api/proposal-calendar-feed/t.ics',
        created: '2026-12-12T10:00:00Z',
      },
    } as any);
    renderWithProviders(<CalendarFeedDialog />);
    await user.click(
      await screen.findByRole('button', { name: 'Make a link' }),
    );
    await waitFor(() =>
      expect(
        vi.mocked(proposalCalendarFeedRetrieve).mock.calls.length,
      ).toBeGreaterThan(1),
    );
    expect(await screen.findByLabelText('Calendar link')).toHaveValue(
      'https://example.com/api/proposal-calendar-feed/t.ics',
    );
  });

  it('asks before revoking a link, and then offers a new one', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalCalendarFeedRetrieve)
      .mockResolvedValueOnce({
        data: {
          active: true,
          created: '2026-12-01T10:00:00Z',
          last_used_at: null,
        },
      } as any)
      .mockResolvedValue({
        data: { active: false, created: null, last_used_at: null },
      } as any);
    vi.mocked(proposalCalendarFeedRevoke).mockResolvedValue({} as any);
    renderWithProviders(<CalendarFeedDialog />);
    await user.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(vi.mocked(useModal().confirm)).toHaveBeenCalled();
    await waitFor(() => expect(proposalCalendarFeedRevoke).toHaveBeenCalled());
    expect(
      await screen.findByRole('button', { name: 'Make a link' }),
    ).toBeInTheDocument();
    expect(screen.getByText('You have no calendar link.')).toBeInTheDocument();
  });
});
