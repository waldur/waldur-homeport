import { DateTime } from 'luxon';

interface EventPeriodValues {
  start_date?: string;
  end_date?: string;
}

/**
 * The event list's created_from/created_to for a day range picked in a
 * filter form. The backend takes Unix seconds, not dates, and its
 * created_to is exclusive: the range ends where the day after end_date
 * begins, so that whole day is included. A date that does not parse (from
 * saved filters or an edited URL) is left out rather than sent as NaN, and
 * a range picked back to front is read the right way round.
 */
export const eventPeriodFilter = (
  values?: EventPeriodValues,
): { created_from?: number; created_to?: number } => {
  let start = parseDay(values?.start_date);
  let end = parseDay(values?.end_date);
  if (start && end && end < start) {
    [start, end] = [end, start];
  }
  const period: { created_from?: number; created_to?: number } = {};
  if (start) {
    period.created_from = start.toSeconds();
  }
  if (end) {
    period.created_to = end.plus({ days: 1 }).toSeconds();
  }
  return period;
};

const parseDay = (value?: string): DateTime | undefined => {
  if (!value) {
    return undefined;
  }
  const day = DateTime.fromISO(value).startOf('day');
  return day.isValid ? day : undefined;
};
