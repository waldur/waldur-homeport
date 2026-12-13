import classNames from 'classnames';
import { DateTime, Info } from 'luxon';
import { FC, useId } from 'react';
import { CallCalendar } from 'waldur-js-client';

import { formatDate, formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { getDateLocale } from '@/i18n/LanguageUtilsService';

import {
  DayEntry,
  dayEntries,
  dayOffLabel,
  daysOffByDate,
  entryLabel,
  gridDays,
  localDay,
} from './callCalendar';

const ENTRY_CLASSES: Record<string, string> = {
  round_start: 'bg-brand-subtle text-brand',
  cutoff: 'bg-brand-subtle text-brand',
  decision: 'bg-warning-subtle text-warning',
  due: 'bg-neutral-subtle text-neutral',
  meeting: 'bg-success-subtle text-success',
};

const entryClass = (entry: DayEntry) =>
  entry.role === 'point'
    ? ENTRY_CLASSES[entry.event.kind]
    : ENTRY_CLASSES[entry.role];

const late = (entry: DayEntry) =>
  entry.event.warnings.includes('past_decision_date');

const Entry: FC<{ entry: DayEntry; showRound: boolean }> = ({
  entry,
  showRound,
}) => (
  <li
    className={classNames(
      'truncate rounded-lg px-1 text-xs leading-5',
      entryClass(entry),
      late(entry) && 'border border-danger',
    )}
    title={[
      entryLabel(entry),
      entry.event.round_name,
      late(entry) ? translate('After the decision date') : null,
    ]
      .filter(Boolean)
      .join(' · ')}
    data-testid="calendar-entry"
    data-role={entry.role}
    data-kind={entry.event.kind}
  >
    {late(entry) ? '⚠ ' : null}
    {entryLabel(entry)}
    {showRound ? (
      <span className="opacity-75"> · {entry.event.round_name}</span>
    ) : null}
  </li>
);

/** The dates in words, for a screen reader and for reading at a glance:
 * one line an event the grid draws on one of the month's own days, in
 * order, its dates and times in the call's time zone as the grid's are. */
const CalendarText: FC<{
  id: string;
  data: CallCalendar;
  month: string;
  entries: ReturnType<typeof dayEntries>;
}> = ({ id, data, month, entries }) => {
  const timezone = data.calendar.timezone;
  const shown = new Set(
    [...entries.entries()]
      .filter(([day]) => day.startsWith(month))
      .flatMap(([, dayItems]) => dayItems.map((entry) => entry.event.uid)),
  );
  const inZone = (instant: string) =>
    DateTime.fromISO(instant).setZone(timezone);
  return (
    <ul id={id} className="sr-only" data-testid="call-calendar-text">
      {data.events
        .filter((event) => shown.has(event.uid))
        .map((event) => (
          <li key={event.uid}>
            {event.kind === 'step'
              ? event.meeting
                ? translate('{step}, {round}: from {start} to {end}', {
                    step: event.step_name,
                    round: event.round_name,
                    start: formatDate(localDay(event.start, timezone)),
                    end: formatDate(localDay(event.end, timezone)),
                  })
                : translate('{step}, {round}: due {date}', {
                    step: event.step_name,
                    round: event.round_name,
                    date: formatDateTime(inZone(event.end)),
                  })
              : `${entryLabel({ event, role: 'point' })}, ${event.round_name}: ${formatDateTime(inZone(event.start))}`}
          </li>
        ))}
    </ul>
  );
};

export const CallCalendarMonth: FC<{
  data: CallCalendar;
  month: string;
  showRound: boolean;
}> = ({ data, month, showRound }) => {
  const textId = useId();
  const days = gridDays(month);
  const entries = dayEntries(data.events, data.calendar.timezone);
  const daysOff = daysOffByDate(data.days_off);
  const today = DateTime.now().setZone(data.calendar.timezone).toISODate();
  const weekdays = Info.weekdays('short', { locale: getDateLocale() });
  return (
    <>
      <div
        role="img"
        aria-label={translate('Calendar of the call')}
        aria-describedby={textId}
        className="grid grid-cols-7 overflow-hidden rounded-lg border border-secondary"
        data-testid="call-calendar-grid"
      >
        {weekdays.map((name) => (
          <div
            key={name}
            className="border-b border-secondary bg-secondary px-2 py-1 text-xs font-medium text-tertiary"
          >
            {name}
          </div>
        ))}
        {days.map((day) => {
          const off = daysOff.get(day);
          const dayEntriesOf = entries.get(day) ?? [];
          return (
            <div
              key={day}
              className={classNames(
                'min-h-24 border-b border-r border-secondary p-1',
                off && 'bg-quaternary',
                !day.startsWith(month) && 'opacity-50',
              )}
              title={off ? dayOffLabel(off) : undefined}
              data-testid="calendar-day"
              data-date={day}
              data-day-off={off?.kind}
            >
              <div
                className={classNames(
                  'mb-1 text-xs',
                  day === today
                    ? 'font-semibold text-brand'
                    : off
                      ? 'text-quaternary'
                      : 'text-secondary',
                )}
              >
                {DateTime.fromISO(day).day}
              </div>
              {dayEntriesOf.length ? (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                  {dayEntriesOf.map((entry) => (
                    <Entry
                      key={`${entry.event.uid}-${entry.role}`}
                      entry={entry}
                      showRound={showRound}
                    />
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
      <CalendarText id={textId} data={data} month={month} entries={entries} />
    </>
  );
};
