import { FC, Ref, useId, useMemo } from 'react';
import type { DiagramPalette } from 'waldur-design-tokens';
import { useDiagramPalette } from 'waldur-design-tokens/react';
import {
  formatDate,
  formatDateTime,
  parseDate,
  translate,
} from 'waldur-i18n-runtime';

import { dayTicks, PlannedRow, RoundPlan } from './plan';
import {
  attentionWarnings,
  scheduleSourceLabel,
  scheduleSourceMark,
  scheduleWarningLabel,
} from './roundSchedule';

const LABEL_WIDTH = 220;
const CHART_WIDTH = 640;
const ROW_HEIGHT = 26;
const TOP = 40;

// The colours live in the drawing itself, so an exported SVG or PNG looks
// as it does on the page, in the theme it was drawn in.
const ganttStyle = (p: DiagramPalette) => `
.wg-bg { fill: ${p.background}; }
.wg-label { fill: ${p.text}; font: 12px sans-serif; }
.wg-muted { fill: ${p.muted}; font: 11px sans-serif; }
.wg-grid { stroke: ${p.line}; }
.wg-bar { fill: ${p.accentMid}; stroke: ${p.accent}; }
.wg-bar-critical { fill: ${p.accent}; stroke: ${p.accentStrong}; stroke-width: 1.5; }
.wg-bar-late { fill: ${p.negativeMid}; stroke: ${p.negative}; }
.wg-bar-late.wg-bar-critical { fill: ${p.negativeStrong}; stroke: ${p.negativeText}; }
.wg-point { fill: ${p.muted}; }
.wg-marker { stroke: ${p.lineStrong}; stroke-dasharray: 4 3; }
.wg-decision { stroke: ${p.negative}; stroke-width: 1.5; }
.wg-decision-text { fill: ${p.negativeText}; font: 600 11px sans-serif; }
.wg-dayoff { fill: ${p.line}; opacity: 0.9; }
.wg-warning { fill: ${p.negativeText}; font: 600 11px sans-serif; }
.wg-editable { cursor: pointer; }
.wg-editable:focus-visible { outline: 2px solid ${p.accentStrong}; outline-offset: 1px; }
`;

// Roughly the width of a character of the bold 11px labels, to tell
// whether a label still fits before the drawing's right edge.
const LABEL_CHAR_WIDTH = 6.6;

const truncate = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

/** The planned bars of one round against its cut-off and decision date. */
export const WorkflowGantt: FC<{
  plan: RoundPlan;
  svgRef?: Ref<SVGSVGElement>;
  /** Given to those who may change the round's schedule: a bar then opens
   * its step's schedule in the round. */
  onEditRow?(row: PlannedRow): void;
}> = ({ plan, svgRef, onEditRow }) => {
  const palette = useDiagramPalette();
  const style = useMemo(() => ganttStyle(palette), [palette]);
  const listId = useId();
  const span = Math.max(plan.totalDays, plan.decisionDay ?? 0, 7) + 3;
  const scale = CHART_WIDTH / span;
  const dayX = (day: number) => LABEL_WIDTH + day * scale;
  const height = TOP + plan.rows.length * ROW_HEIGHT + 16;
  const width = LABEL_WIDTH + CHART_WIDTH + 20;
  const origin = plan.anchor ?? plan.cutoff;
  const tickLabel = (day: number) =>
    origin
      ? formatDate(parseDate(origin).plus({ days: day }))
      : translate('Day {day}', { day });
  const editable = (row: PlannedRow) => Boolean(onEditRow && row.scheduled);
  const decisionLabel =
    plan.decisionDay != null
      ? translate('Decision due, day {day}', {
          day: Math.round(plan.decisionDay),
        })
      : '';
  // Right of its line while it fits; otherwise ending at the line, so a
  // decision due near the end of the chart is not cut off. It sits above
  // the tick labels, on the line of the start marker's label.
  const decisionLabelFits =
    plan.decisionDay != null &&
    dayX(plan.decisionDay) + 3 + decisionLabel.length * LABEL_CHAR_WIDTH <=
      width - 4;
  return (
    // The canvas colour fills the rest of a wider container, so the drawing
    // keeps its text size and no strip of another colour shows beside it.
    <div style={{ background: palette.background }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        className="block"
        style={{ maxWidth: width }}
        role="img"
        aria-label={translate('Planned timeline')}
        aria-describedby={listId}
        data-testid="workflow-gantt"
      >
        <style>{style}</style>
        <defs>
          <pattern
            id="wg-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill={palette.background} />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke={palette.accent}
              strokeWidth="3"
            />
          </pattern>
        </defs>
        <rect className="wg-bg" width={width} height={height} />
        {(plan.daysOff ?? [])
          .filter((off) => off.day + 1 > 0 && off.day < span)
          .map((off) => (
            <rect
              key={off.date}
              className="wg-dayoff"
              data-testid="gantt-day-off"
              data-kind={off.kind}
              x={dayX(Math.max(0, off.day))}
              y={TOP - 8}
              width={Math.max(
                1,
                (Math.min(off.day + 1, span) - Math.max(0, off.day)) * scale,
              )}
              height={height - TOP}
            >
              <title>{`${formatDate(parseDate(off.date))}: ${off.name}`}</title>
            </rect>
          ))}
        {dayTicks(span).map((day) => {
          const label = tickLabel(day);
          // Right of its line while it fits, else ending at it, so the
          // last date is not cut off at the drawing's edge.
          const fits =
            dayX(day) + 2 + label.length * LABEL_CHAR_WIDTH <= width - 4;
          return (
            <g key={day}>
              <line
                className="wg-grid"
                x1={dayX(day)}
                x2={dayX(day)}
                y1={TOP - 8}
                y2={height - 8}
              />
              <text
                className="wg-muted"
                x={fits ? dayX(day) + 2 : dayX(day) - 2}
                y={TOP - 12}
                textAnchor={fits ? 'start' : 'end'}
                data-testid="gantt-tick-label"
              >
                {label}
              </text>
            </g>
          );
        })}
        <line
          className="wg-marker"
          x1={dayX(0)}
          x2={dayX(0)}
          y1={12}
          y2={height - 8}
        />
        <text className="wg-muted" x={dayX(0) + 2} y={12}>
          {plan.phase
            ? translate('Run opens')
            : plan.openEnded
              ? translate('Submission')
              : plan.cutoff
                ? translate('Cut-off')
                : translate('Evaluation starts')}
        </text>
        {plan.decisionDay != null && (
          <g data-testid="gantt-decision">
            <line
              className="wg-decision"
              x1={dayX(plan.decisionDay)}
              x2={dayX(plan.decisionDay)}
              y1={12}
              y2={height - 8}
            />
            <text
              className="wg-decision-text"
              x={
                decisionLabelFits
                  ? dayX(plan.decisionDay) + 3
                  : dayX(plan.decisionDay) - 3
              }
              y={12}
              textAnchor={decisionLabelFits ? 'start' : 'end'}
              data-testid="gantt-decision-label"
            >
              {decisionLabel}
            </text>
          </g>
        )}
        {plan.rows.map((row, index) => {
          const y = TOP + index * ROW_HEIGHT;
          const className = [
            'wg-bar',
            row.critical ? 'wg-bar-critical' : '',
            row.late ? 'wg-bar-late' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const warnings = row.scheduled
            ? attentionWarnings(row.scheduled)
            : [];
          const mark = row.scheduled
            ? scheduleSourceMark(row.scheduled.source)
            : '';
          const canEdit = editable(row);
          return (
            <g
              key={row.key}
              data-testid={`gantt-row-${row.key}`}
              data-late={row.late ? 'true' : 'false'}
              data-critical={row.critical ? 'true' : 'false'}
              data-source={row.scheduled?.source ?? undefined}
              className={canEdit ? 'wg-editable' : undefined}
              role={canEdit ? 'button' : undefined}
              tabIndex={canEdit ? 0 : undefined}
              aria-label={
                canEdit
                  ? translate('Change the schedule of {step}', {
                      step: row.name,
                    })
                  : undefined
              }
              onClick={canEdit ? () => onEditRow(row) : undefined}
              onKeyDown={
                canEdit
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onEditRow(row);
                      }
                    }
                  : undefined
              }
            >
              <title>
                {[
                  row.name,
                  translate('Day {start} to {end}', {
                    start: Math.round(row.start),
                    end: Math.round(row.end),
                  }),
                  row.conditional ? translate('If its condition holds') : null,
                  row.critical ? translate('On the critical path') : null,
                  row.roundScoped ? translate('Once per round') : null,
                  row.late ? translate('Ends after the decision is due') : null,
                  row.scheduled?.due_at
                    ? translate('Due {date} ({source})', {
                        date: formatDateTime(row.scheduled.due_at),
                        source: scheduleSourceLabel(row.scheduled.source),
                      })
                    : null,
                  ...warnings.map(scheduleWarningLabel),
                ]
                  .filter(Boolean)
                  .join('\n')}
              </title>
              <text className="wg-label" x={8} y={y + 16}>
                {truncate(row.name, 30)}
              </text>
              {row.noDuration ? (
                <path
                  className="wg-point"
                  d={`M ${dayX(row.start)} ${y + 6} l 6 6 l -6 6 l -6 -6 z`}
                />
              ) : (
                <rect
                  className={className}
                  x={dayX(row.start)}
                  y={y + 5}
                  width={Math.max(2, (row.end - row.start) * scale)}
                  height={ROW_HEIGHT - 10}
                  rx={3}
                  style={
                    row.conditional && !row.late
                      ? { fill: 'url(#wg-hatch)' }
                      : undefined
                  }
                />
              )}
              {row.roundScoped || mark || warnings.length ? (
                <text className="wg-muted" x={dayX(row.end) + 6} y={y + 16}>
                  {warnings.length ? (
                    <tspan className="wg-warning" data-testid="gantt-warning">
                      {'⚠ '}
                    </tspan>
                  ) : null}
                  {[mark, row.roundScoped ? translate('once per round') : '']
                    .filter(Boolean)
                    .join(' · ')}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <GanttText
        id={listId}
        plan={plan}
        dayLabel={origin ? tickLabel : undefined}
      />
    </div>
  );
};

/**
 * The bars in words, for a screen reader: each step's first and last day
 * (and dates, when the round has a cut-off), its length and its flags.
 */
const GanttText: FC<{
  id: string;
  plan: RoundPlan;
  dayLabel?: (day: number) => string;
}> = ({ id, plan, dayLabel }) => (
  <ul id={id} className="sr-only" data-testid="workflow-gantt-text">
    {plan.rows.map((row) => (
      <li key={row.key}>
        {[
          row.noDuration
            ? translate('{step}: on day {day}, no duration', {
                step: row.name,
                day: Math.round(row.start),
              })
            : translate('{step}: day {start} to day {end}, {days} days', {
                step: row.name,
                start: Math.round(row.start),
                end: Math.round(row.end),
                days: Math.round(row.end - row.start),
              }),
          row.scheduled?.due_at
            ? translate('{start} to {end}, {source}', {
                start: formatDateTime(row.scheduled.start),
                end: formatDateTime(row.scheduled.due_at),
                source: scheduleSourceLabel(row.scheduled.source),
              })
            : dayLabel && !row.noDuration
              ? translate('{start} to {end}', {
                  start: dayLabel(row.start),
                  end: dayLabel(row.end),
                })
              : null,
          ...(row.scheduled
            ? attentionWarnings(row.scheduled).map(scheduleWarningLabel)
            : []),
          row.conditional ? translate('if its condition holds') : null,
          row.critical ? translate('on the critical path') : null,
          row.roundScoped ? translate('once per round') : null,
          row.late ? translate('ends after the decision is due') : null,
        ]
          .filter(Boolean)
          .join('; ')}
      </li>
    ))}
    {plan.daysOff?.length ? (
      <li>
        {translate('Days off: {days}', {
          days:
            plan.daysOff
              .filter((off) => off.kind !== 'weekend')
              .map((off) => `${formatDate(parseDate(off.date))} (${off.name})`)
              .join(', ') || translate('weekends only'),
        })}
      </li>
    ) : null}
    {plan.decisionDay != null ? (
      <li>
        {translate('Decision due, day {day}', {
          day: Math.round(plan.decisionDay),
        })}
        {dayLabel ? ` (${dayLabel(plan.decisionDay)})` : null}
      </li>
    ) : null}
  </ul>
);
