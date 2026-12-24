import { WarningIcon } from '@phosphor-icons/react';
import { DateTime } from 'luxon';
import { FC, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatDate,
  formatShortMonth,
  getDateLocale,
  parseDate,
  translate,
} from 'waldur-i18n-runtime';
import { cn, Tooltip } from 'waldur-ui';

import { DayOffBand, PlannedRow, RoundPlan } from './plan';
import {
  attentionWarnings,
  onCalendar,
  scheduleSourceLabel,
  scheduleSourceMark,
  scheduleWarningLabel,
} from './roundSchedule';

/** A run of consecutive days off of one sort: weekends, or the rest. */
interface DayOffRun {
  start: number;
  end: number;
  weekend: boolean;
  names: string[];
  first: string;
  last: string;
}

/** Merges the days off into runs, so a closure is one band, not ten. */
export const dayOffRuns = (days: DayOffBand[], span: number): DayOffRun[] => {
  const runs: DayOffRun[] = [];
  for (const day of [...days].sort((a, b) => a.day - b.day)) {
    if (day.day + 1 <= 0 || day.day >= span) continue;
    const weekend = day.kind === 'weekend';
    const last = runs[runs.length - 1];
    // The next day starts where the last one ends, give or take the hour a
    // clock change adds or takes away.
    if (
      last &&
      last.weekend === weekend &&
      Math.abs(last.end - day.day) < 0.2
    ) {
      last.end = Math.min(span, day.day + 1);
      last.last = day.date;
      if (!weekend && !last.names.includes(day.name)) last.names.push(day.name);
    } else {
      runs.push({
        start: Math.max(0, day.day),
        end: Math.min(span, day.day + 1),
        weekend,
        names: weekend ? [] : [day.name],
        first: day.date,
        last: day.date,
      });
    }
  }
  return runs;
};

const runDates = (run: DayOffRun) =>
  run.first === run.last
    ? formatDate(parseDate(run.first))
    : `${formatDate(parseDate(run.first))} – ${formatDate(parseDate(run.last))}`;

/** The first of each month after the origin, as days from it. */
/** Room a month needs for its label: "Mar 2027", or "Mar" alone. */
const LONG_MONTH_PX = 80;
const SHORT_MONTH_PX = 36;

/**
 * The first of each month after the origin, as days from it, labelled as
 * the room allows: with the year, without it (but for January), or only
 * every second or third month.
 */
export const monthTicks = (
  origin: DateTime,
  span: number,
  pxPerDay: number,
) => {
  const monthPx = pxPerDay * 30.4;
  const every =
    monthPx >= SHORT_MONTH_PX ? 1 : monthPx * 2 >= SHORT_MONTH_PX ? 2 : 3;
  const short = (month: DateTime) =>
    month.month === 1
      ? formatShortMonth(month)
      : month.setLocale(getDateLocale()).toLocaleString({ month: 'short' });
  const ticks: { day: number; label: string | null }[] = [];
  if (!origin.isValid) return ticks;
  let month = origin.startOf('month').plus({ months: 1 });
  for (let index = 0; ; index++) {
    // From the origin itself, as the bars are, not from its midnight.
    const day = month.diff(origin, 'days').days;
    if (day >= span) break;
    ticks.push({
      day,
      label:
        index % every
          ? null
          : monthPx >= LONG_MONTH_PX
            ? formatShortMonth(month)
            : short(month),
    });
    month = month.plus({ months: 1 });
  }
  return ticks;
};

/**
 * The layouts by width: name and due date in columns beside the bars; the
 * due date under the name, beside the bars; or both above the bar.
 */
type Layout = 'wide' | 'compact' | 'stacked';
export const layoutFor = (width: number): Layout =>
  width < 560 ? 'stacked' : width < 900 ? 'compact' : 'wide';
/** The labels beside the bars (w-84, w-48), and room after the last bar. */
const LABELS_PX = { wide: 336, compact: 192, stacked: 0 };
const END_PX = 48;
/** Roughly the width of a character of the 12px labels. */
const CHAR_PX = 6.5;

const barClasses = (row: PlannedRow) =>
  cn(
    'absolute top-1/2 h-4 -translate-y-1/2 rounded-sm border',
    row.late
      ? row.critical
        ? 'border-danger bg-danger'
        : 'border-danger bg-danger-subtle'
      : row.critical
        ? 'border-brand bg-brand-solid'
        : 'border-brand bg-brand-subtle',
    row.conditional && 'border-dashed',
    row.conditional && !row.late && !row.critical && 'bg-primary',
  );

/** What a step's tooltip says: its dates, length, where they come from and
 * what needs a look. */
const RowSummary: FC<{
  row: PlannedRow;
  unit: string;
  show(value: string): string;
}> = ({ row, unit, show }) => {
  const step = row.scheduled;
  const warnings = step ? attentionWarnings(step) : [];
  return (
    <div className="flex flex-col gap-0.5 text-start">
      <span className="font-semibold">{row.name}</span>
      {step ? (
        <span>
          {step.due_at
            ? `${show(step.start)} → ${show(step.due_at)}`
            : show(step.start)}
        </span>
      ) : null}
      {step?.duration_in_days != null ? (
        <span>
          {translate('{count} {unit}', {
            count: step.duration_in_days,
            unit,
          })}
          {step.source ? ` · ${scheduleSourceLabel(step.source)}` : null}
        </span>
      ) : null}
      {row.conditional ? (
        <span>{translate('Runs only if its condition holds')}</span>
      ) : null}
      {warnings.map((warning) => (
        <span key={warning}>⚠ {scheduleWarningLabel(warning)}</span>
      ))}
    </div>
  );
};

/** One of the legend's keys: a swatch and what it means. */
const Key: FC<{ swatch: ReactNode; label: string }> = ({ swatch, label }) => (
  <span className="inline-flex items-center gap-1.5">
    {swatch}
    {label}
  </span>
);

const swatch = (className: string) => (
  <span
    className={cn(
      'inline-block h-3 w-5 rounded-sm border border-secondary',
      className,
    )}
  />
);

/** Measures an element's width, and again whenever it changes. */
const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

/** The calendar behind a stretch of bars: days off, months and markers. */
const CalendarLayer: FC<{
  runs: DayOffRun[];
  ticks: { day: number }[];
  decisionDay: number | null;
  today: number | null;
  /** Weekends too: off where a day is a pixel or two wide. */
  weekends: boolean;
  pct(day: number): string;
  className?: string;
}> = ({ runs, ticks, decisionDay, today, weekends, pct, className }) => (
  <div
    className={cn('pointer-events-none absolute', className)}
    aria-hidden="true"
  >
    {runs
      .filter((run) => weekends || !run.weekend)
      .map((run) => (
        <div
          key={run.first}
          className={cn(
            'absolute inset-y-0',
            run.weekend ? 'bg-secondary' : 'bg-tertiary',
          )}
          style={{ left: pct(run.start), width: pct(run.end - run.start) }}
          data-testid="timeline-day-off"
        />
      ))}
    {ticks.map((tick) => (
      <div
        key={tick.day}
        className="absolute inset-y-0 border-s border-secondary"
        style={{ left: pct(tick.day) }}
      />
    ))}
    <div
      className="absolute inset-y-0 border-s border-dashed border-primary"
      style={{ left: pct(0) }}
    />
    {decisionDay != null ? (
      <div
        className="absolute inset-y-0 border-s-2 border-danger"
        style={{ left: pct(decisionDay) }}
      />
    ) : null}
    {today != null ? (
      <div
        className="absolute inset-y-0 border-s-2 border-dashed border-brand"
        style={{ left: pct(today) }}
      />
    ) : null}
  </div>
);

/**
 * A round's plan as a timeline that fills its container: a row per step,
 * with its due date and its bar against the working calendar, the cut-off,
 * the decision and today. On a narrow screen a step's name and due date sit
 * above its bar. Hovering or focusing a step tells its dates; choosing one
 * reports it, for the caller to show more.
 */
export const RoundTimeline: FC<{
  plan: RoundPlan;
  /** Durations count working days: the tooltips say so. */
  countsWorkingDays: boolean;
  selectedKey?: string | null;
  onSelect?(key: string | null): void;
  /** Steps to point out, e.g. while a warning naming them is hovered. */
  highlightKeys?: string[];
}> = ({ plan, countsWorkingDays, selectedKey, onSelect, highlightKeys }) => {
  const [ref, width] = useWidth();
  // Until it is measured, as on a laptop.
  const measured = width || 1000;
  const layout = layoutFor(measured);
  const stacked = layout === 'stacked';
  const trackPx = Math.max(120, measured - LABELS_PX[layout] - END_PX);
  const span = Math.max(plan.totalDays, plan.decisionDay ?? 0, 7) + 3;
  const pxPerDay = trackPx / span;
  const pct = (day: number) => `${(Math.max(0, day) / span) * 100}%`;
  const origin = plan.anchor ?? plan.cutoff;
  // Dates as the call's calendar reads them, where its deadlines end.
  const show = (value: string) => formatDate(onCalendar(value, plan.schedule));
  // Months turn at midnight where the call works, as its days off do.
  const zone = plan.schedule?.calendar.timezone || undefined;
  const ticks = useMemo(
    () =>
      origin
        ? monthTicks(
            zone ? parseDate(origin).setZone(zone) : parseDate(origin),
            span,
            pxPerDay,
          )
        : [],
    [origin, zone, span, pxPerDay],
  );
  const runs = useMemo(
    () => dayOffRuns(plan.daysOff ?? [], span),
    [plan.daysOff, span],
  );
  const todayDay = origin
    ? DateTime.now().diff(parseDate(origin), 'days').days
    : null;
  const today =
    todayDay != null && todayDay > 0 && todayDay < span ? todayDay : null;
  // A weekend narrower than this is noise, not information.
  const weekends = pxPerDay * 2 >= 3;
  const unit = countsWorkingDays
    ? translate('working days')
    : translate('days');
  const startName = plan.phase
    ? translate('Run opens')
    : plan.openEnded
      ? translate('Submission')
      : plan.cutoff
        ? translate('Cut-off')
        : translate('Evaluation starts');
  const decisionLabel =
    plan.decisionDay == null
      ? null
      : plan.schedule?.decision_date
        ? // The round's own date: a day count from the cut-off's time of day
          // can round onto the next day.
          translate('Decision {date}', {
            date: show(plan.schedule.decision_date),
          })
        : origin
          ? translate('Decision {date}', {
              date: formatDate(
                parseDate(origin).plus({ days: Math.round(plan.decisionDay) }),
              ),
            })
          : translate('Decision, day {day}', {
              day: Math.round(plan.decisionDay),
            });
  // The start's date gives way when the decision label comes too close.
  const startWithDate = origin ? `${startName} ${show(origin)}` : startName;
  const roomBeforeDecision =
    plan.decisionDay == null ? Infinity : plan.decisionDay * pxPerDay;
  const startLabel =
    startWithDate.length * CHAR_PX + 12 <= roomBeforeDecision
      ? startWithDate
      : startName;
  const decisionLate = plan.rows.some((row) => row.late);
  // A label that would run past the right edge ends at its line instead.
  const markerLabel = (day: number, text: string) =>
    day * pxPerDay + text.length * CHAR_PX + 8 > trackPx + END_PX
      ? '-translate-x-full pe-1'
      : 'ps-1';

  const header = (
    <div className="relative h-full">
      <span
        className="absolute top-0 whitespace-nowrap ps-1 text-tertiary"
        style={{ left: pct(0) }}
      >
        {startLabel}
      </span>
      {decisionLabel ? (
        <span
          className={cn(
            'absolute top-0 whitespace-nowrap font-semibold',
            decisionLate ? 'text-danger' : 'text-primary',
            markerLabel(plan.decisionDay!, decisionLabel),
          )}
          style={{ left: pct(plan.decisionDay!) }}
          data-testid="timeline-decision"
        >
          {decisionLabel}
        </span>
      ) : null}
      {today != null ? (
        <span
          className={cn(
            'absolute top-5 whitespace-nowrap font-semibold text-brand',
            markerLabel(today, translate('Today')),
          )}
          style={{ left: pct(today) }}
        >
          {translate('Today')}
        </span>
      ) : null}
      {ticks.map((tick) =>
        tick.label ? (
          <span
            key={tick.day}
            className="absolute bottom-2 whitespace-nowrap ps-1 text-tertiary"
            style={{ left: pct(tick.day) }}
            data-testid="timeline-month"
          >
            {tick.label}
          </span>
        ) : null,
      )}
      {runs
        .filter((run) => !run.weekend)
        .map((run) => (
          <Tooltip
            key={run.first}
            label={`${run.names.join(', ')}: ${runDates(run)}`}
            autoWidth
          >
            <button
              type="button"
              aria-label={`${run.names.join(', ')}: ${runDates(run)}`}
              className="absolute bottom-0 h-1.5 cursor-default rounded-sm bg-quaternary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand"
              style={{
                left: pct(run.start),
                width: `max(4px, ${pct(run.end - run.start)})`,
              }}
              data-testid="timeline-named-day-off"
            />
          </Tooltip>
        ))}
    </div>
  );

  return (
    <div ref={ref} data-testid="round-timeline" data-layout={layout}>
      <div className="relative">
        {stacked ? null : (
          <CalendarLayer
            className={cn(
              'inset-y-0 end-12',
              layout === 'wide' ? 'start-84' : 'start-48',
            )}
            runs={runs}
            ticks={ticks}
            decisionDay={plan.decisionDay}
            today={today}
            weekends={weekends}
            pct={pct}
          />
        )}

        {/* Header: markers, months, and the named days off. */}
        <div className="relative flex h-14 items-end text-xs">
          {layout === 'wide' ? (
            <>
              <div className="w-56 shrink-0 px-2 pb-2 font-medium text-tertiary">
                {translate('Step')}
              </div>
              <div className="w-28 shrink-0 px-2 pb-2 text-end font-medium text-tertiary">
                {translate('Due')}
              </div>
            </>
          ) : layout === 'compact' ? (
            <div className="w-48 shrink-0 px-2 pb-2 font-medium text-tertiary">
              {translate('Step and due date')}
            </div>
          ) : null}
          <div className="relative me-12 h-full flex-1">{header}</div>
        </div>

        {/* A row per step. */}
        <ul className="relative m-0 list-none border-t border-secondary p-0">
          {plan.rows.map((row) => {
            const selected = row.key === selectedKey;
            const pointed = selected || highlightKeys?.includes(row.key);
            const step = row.scheduled;
            const warnings = step ? attentionWarnings(step) : [];
            const mark = step ? scheduleSourceMark(step.source) : '';
            const labelCell = cn(
              'flex items-center group-hover:bg-secondary',
              pointed && 'bg-brand-subtle group-hover:bg-brand-subtle',
            );
            const name = (
              <span
                className={cn(
                  labelCell,
                  'min-w-0 px-2',
                  stacked ? 'flex-1' : 'h-full w-56 shrink-0',
                  selected && 'font-semibold',
                )}
              >
                <span className="truncate">{row.name}</span>
              </span>
            );
            const due = (
              <span
                className={cn(
                  labelCell,
                  'shrink-0 justify-end px-2',
                  stacked ? '' : 'h-full w-28',
                  row.late ? 'font-semibold text-danger' : 'text-tertiary',
                )}
                data-testid="gantt-due"
              >
                {step?.due_at ? show(step.due_at) : null}
              </span>
            );
            const compactLabel = (
              <span
                className={cn(
                  labelCell,
                  'h-full w-48 min-w-0 shrink-0 flex-col items-start justify-center px-2',
                )}
              >
                <span
                  className={cn('w-full truncate', selected && 'font-semibold')}
                >
                  {row.name}
                </span>
                <span
                  className={cn(
                    'text-xs',
                    row.late ? 'font-semibold text-danger' : 'text-tertiary',
                  )}
                  data-testid="gantt-due"
                >
                  {step?.due_at ? show(step.due_at) : null}
                </span>
              </span>
            );
            const track = (
              <span
                className={cn(
                  'relative me-12 flex-1',
                  stacked ? 'h-6' : 'h-full',
                )}
              >
                {stacked ? (
                  <CalendarLayer
                    className="inset-0"
                    runs={runs}
                    ticks={ticks}
                    decisionDay={plan.decisionDay}
                    today={today}
                    weekends={false}
                    pct={pct}
                  />
                ) : null}
                {row.noDuration ? (
                  <span
                    className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-quaternary"
                    style={{ left: pct(row.start) }}
                  />
                ) : (
                  <span
                    className={cn(
                      barClasses(row),
                      'group-hover:outline-2 group-hover:outline-offset-1 group-hover:outline-brand',
                      pointed && 'outline-2 outline-offset-1 outline-brand',
                    )}
                    style={{
                      left: pct(row.start),
                      width: `max(3px, ${pct(row.end - row.start)})`,
                    }}
                  />
                )}
                {warnings.length || mark ? (
                  <span
                    className="absolute top-1/2 inline-flex -translate-y-1/2 items-center gap-1 whitespace-nowrap ps-1.5 text-xs text-tertiary"
                    style={{ left: pct(row.end) }}
                  >
                    {warnings.length ? (
                      <WarningIcon
                        weight="bold"
                        className="text-warning"
                        aria-hidden="true"
                      />
                    ) : null}
                    {stacked ? null : mark}
                  </span>
                ) : null}
              </span>
            );
            return (
              <li
                key={row.key}
                className={cn(stacked && 'border-b border-secondary')}
              >
                <Tooltip
                  label={<RowSummary row={row} unit={unit} show={show} />}
                  autoWidth
                  side="top"
                >
                  <button
                    type="button"
                    className={cn(
                      'group flex w-full text-start text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand',
                      stacked
                        ? 'flex-col gap-1 py-2'
                        : layout === 'compact'
                          ? 'h-12 items-center'
                          : 'h-9 items-center',
                    )}
                    aria-pressed={onSelect ? selected : undefined}
                    onClick={() => onSelect?.(selected ? null : row.key)}
                    data-testid={`timeline-row-${row.key}`}
                    data-late={row.late ? 'true' : 'false'}
                    data-pointed={pointed ? 'true' : 'false'}
                  >
                    {stacked ? (
                      <>
                        <span className="flex w-full">
                          {name}
                          {due}
                        </span>
                        <span className="flex w-full">{track}</span>
                      </>
                    ) : layout === 'compact' ? (
                      <>
                        {compactLabel}
                        {track}
                      </>
                    ) : (
                      <>
                        {name}
                        {due}
                        {track}
                      </>
                    )}
                    {/* The tooltip is read only while it shows. */}
                    <span className="sr-only">
                      {step
                        ? `, ${translate('starts {date}', { date: show(step.start) })}`
                        : null}
                      {row.conditional
                        ? `, ${translate('Runs only if its condition holds')}`
                        : null}
                      {warnings.map(
                        (warning) => `, ${scheduleWarningLabel(warning)}`,
                      )}
                    </span>
                  </button>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      </div>
      <div
        className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tertiary"
        data-testid="timeline-legend"
      >
        <Key
          swatch={swatch('border-brand bg-brand-solid')}
          label={translate("Sets the round's length")}
        />
        <Key
          swatch={swatch('border-brand bg-brand-subtle')}
          label={translate('Runs beside a longer step')}
        />
        <Key
          swatch={swatch('border-danger bg-danger')}
          label={translate("Sets the round's length, due after the decision")}
        />
        <Key
          swatch={swatch('border-danger bg-danger-subtle')}
          label={translate('Beside a longer step, due after the decision')}
        />
        <Key
          swatch={swatch('border-dashed border-brand bg-primary')}
          label={translate('If its condition holds')}
        />
        {plan.rows.some((row) => row.noDuration) ? (
          <Key
            swatch={
              <span className="mx-1.5 inline-block size-2 rotate-45 bg-quaternary" />
            }
            label={translate('No duration set')}
          />
        ) : null}
        <Key
          swatch={swatch('border-secondary bg-secondary')}
          label={translate('Weekend')}
        />
        <Key
          swatch={swatch('border-secondary bg-tertiary')}
          label={translate('Holiday or closure')}
        />
      </div>
    </div>
  );
};
