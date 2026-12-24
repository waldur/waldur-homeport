import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { dayOffRuns, layoutFor, monthTicks } from './RoundTimeline';

describe('layoutFor', () => {
  it('stacks a step above its bar on a phone, then puts it beside', () => {
    expect(layoutFor(320)).toBe('stacked');
    expect(layoutFor(559)).toBe('stacked');
    expect(layoutFor(560)).toBe('compact');
    expect(layoutFor(899)).toBe('compact');
    expect(layoutFor(900)).toBe('wide');
  });
});

describe('monthTicks', () => {
  const origin = DateTime.fromISO('2027-02-18');

  it('marks the first of each month after the origin', () => {
    const ticks = monthTicks(origin, 120, 10);
    expect(ticks.map((tick) => tick.day)).toEqual([11, 42, 72, 103]);
    expect(ticks.every((tick) => tick.label)).toBe(true);
  });

  it('counts from the origin itself, as the bars do', () => {
    const evening = DateTime.fromISO('2027-02-18T18:00:00', { zone: 'UTC' });
    expect(monthTicks(evening, 40, 10)[0].day).toBe(10.25);
  });

  it('marks nothing for an origin that is not a date', () => {
    expect(monthTicks(DateTime.fromISO('not a date'), 40, 10)).toEqual([]);
  });

  it('shortens the labels, then labels every other month, as room runs out', () => {
    const long = monthTicks(origin, 120, 3)[0].label!;
    const short = monthTicks(origin, 120, 1.5)[0].label!;
    expect(short.length).toBeLessThan(long.length);
    const sparse = monthTicks(origin, 120, 0.8);
    expect(sparse.map((tick) => Boolean(tick.label))).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});

describe('dayOffRuns', () => {
  const day = (offset: number, date: string) => ({
    day: offset,
    kind: 'closure',
    name: 'Summer closure',
    date,
  });

  it('keeps a closure one band across a clock change', () => {
    // The clocks go back on the 2nd: that night has 25 hours.
    const runs = dayOffRuns(
      [
        day(0.4, '2027-10-30'),
        day(1.4, '2027-10-31'),
        day(2.44, '2027-11-01'),
        day(3.44, '2027-11-02'),
      ] as any,
      30,
    );
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ first: '2027-10-30', last: '2027-11-02' });
  });

  it('splits days that are apart', () => {
    expect(
      dayOffRuns([day(1, '2027-01-02'), day(5, '2027-01-06')] as any, 30),
    ).toHaveLength(2);
  });
});
