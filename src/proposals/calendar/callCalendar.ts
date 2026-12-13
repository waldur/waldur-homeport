import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import {
  CallCalendarEvent,
  DayOff,
  proposalProtectedCallsCalendarRetrieve,
} from 'waldur-js-client';

import { translate } from '@/i18n';

/** What a day of the month shows of an event: a round's date, a step's due
 * date, or a day of a meeting (a step run once per round for the whole
 * round, as a panel is). */
type DayEntryRole = 'point' | 'due' | 'meeting';

export interface DayEntry {
  event: CallCalendarEvent;
  role: DayEntryRole;
}

/** The days the month's grid draws, as ISO dates: whole weeks, Monday
 * first, from the week of the month's first day to the week of its last. */
export const gridDays = (month: string): string[] => {
  const first = DateTime.fromISO(`${month}-01`);
  const start = first.minus({ days: first.weekday - 1 });
  const last = first.endOf('month').startOf('day');
  const end = last.plus({ days: 7 - last.weekday });
  const days: string[] = [];
  for (let day = start; day <= end; day = day.plus({ days: 1 })) {
    days.push(day.toISODate());
  }
  return days;
};

export const shiftMonth = (month: string, by: number): string =>
  DateTime.fromISO(`${month}-01`).plus({ months: by }).toFormat('yyyy-MM');

export const currentMonth = (): string => DateTime.now().toFormat('yyyy-MM');

/** The calendar day ``instant`` falls on in the call's time zone. */
export const localDay = (instant: string, timezone: string): string =>
  DateTime.fromISO(instant, { setZone: true })
    .setZone(timezone || 'UTC')
    .toISODate();

/** Each day's entries. A round's date sits on its day; a step on the day it
 * is due; a meeting on every day it runs. */
export const dayEntries = (
  events: CallCalendarEvent[],
  timezone: string,
): Map<string, DayEntry[]> => {
  const days = new Map<string, DayEntry[]>();
  const add = (day: string, entry: DayEntry) =>
    days.set(day, [...(days.get(day) ?? []), entry]);
  for (const event of events) {
    if (event.kind !== 'step') {
      add(localDay(event.start, timezone), { event, role: 'point' });
    } else if (event.meeting) {
      let day = DateTime.fromISO(localDay(event.start, timezone));
      const last = DateTime.fromISO(localDay(event.end, timezone));
      for (; day <= last; day = day.plus({ days: 1 })) {
        add(day.toISODate(), { event, role: 'meeting' });
      }
    } else {
      add(localDay(event.end, timezone), { event, role: 'due' });
    }
  }
  return days;
};

export const daysOffByDate = (daysOff: DayOff[]): Map<string, DayOff> =>
  new Map(daysOff.map((day) => [day.date, day]));

export const entryLabel = ({ event, role }: DayEntry): string => {
  if (role === 'due') {
    return translate('{step} due', { step: event.step_name });
  }
  if (role === 'meeting') {
    return event.step_name;
  }
  switch (event.kind) {
    case 'round_start':
      return translate('Round opens');
    case 'cutoff':
      return translate('Cut-off');
    case 'decision':
      return translate('Decision due');
    default:
      return event.title;
  }
};

export const dayOffLabel = (day: DayOff): string =>
  day.name ||
  {
    weekend: translate('Weekend'),
    public_holiday: translate('Public holiday'),
    closure: translate('Closure'),
    call: translate("Call's day off"),
  }[day.kind];

const callCalendarKey = (
  callUuid: string,
  first: string,
  last: string,
  roundUuid?: string,
) => ['call-calendar', callUuid, first, last, roundUuid ?? null];

/** The call's dates over the days the month's grid draws. */
export const useCallCalendar = (
  callUuid: string,
  month: string,
  roundUuid?: string,
) => {
  const days = gridDays(month);
  const first = days[0];
  const last = days[days.length - 1];
  return useQuery({
    queryKey: callCalendarKey(callUuid, first, last, roundUuid),
    queryFn: () =>
      proposalProtectedCallsCalendarRetrieve({
        path: { uuid: callUuid },
        query: {
          start: first,
          end: last,
          ...(roundUuid ? { round_uuid: roundUuid } : {}),
        },
      }).then((response) => response.data),
    // Keep drawing the last month while the next one loads, so the grid
    // does not collapse to a spinner and back on every step.
    placeholderData: keepPreviousData,
  });
};
