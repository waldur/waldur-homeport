import { describe, expect, it } from 'vitest';

import { ProjectUsageReport } from './ProjectUsageReport';
import { buildUsageSheets } from './reportExcel';
import {
  buildPieOptions,
  buildProjectPieOptions,
  buildProjectTimeseriesOptions,
  buildTimeseriesOptions,
} from './usageChartOptions';

const GBP = { name: 'GBP', counts_per_unit: 1_000_000 };
const NHR = { name: 'NHR', counts_per_unit: 3600 };
const CPUHR = { name: 'CPUHR', counts_per_unit: 3600 };

const makeReport = (project: string, seconds: number, units = {}) =>
  ProjectUsageReport.fromApiResponse({
    id: 1,
    year: 2026,
    month: 8,
    project_identifier: project,
    resource: 'cluster-a',
    is_complete: true,
    report: {
      project,
      users: { [`alice.${project}`]: 'alice' },
      reports: {
        '2026-08-01': {
          is_complete: true,
          reports: { alice: { seconds } },
          components: { cpu: { alice: { seconds: 7200 } } },
        },
      },
      ...units,
    },
  } as any);

const pounds = makeReport('a.portal', 12_500_000, {
  usage_unit: GBP,
  component_units: { cpu: CPUHR },
});
const nodeHours = makeReport('b.portal', 7200, { usage_unit: NHR });
const unlabelled = makeReport('b.portal', 3600);

const sheet = (reports: ProjectUsageReport[], name: string) =>
  buildUsageSheets(reports).find((s) => s.name === name)!.rows;

describe('OpenPortal usage units', () => {
  it('counts a currency in that currency, not in hours', () => {
    expect(pounds.totalAmount()).toBe(12.5);
    expect(pounds.amountForUser('alice')).toBe(12.5);
  });

  it('reads a report without a unit as hours', () => {
    expect(unlabelled.totalAmount()).toBe(1);
  });

  it('adds up hours from before and after units', () => {
    const combined = ProjectUsageReport.combine([unlabelled, nodeHours]);
    expect(combined.unit).toEqual(NHR);
    expect(combined.totalAmount()).toBe(3);
  });

  it('keeps the units when it combines reports', () => {
    const combined = ProjectUsageReport.combine([pounds, pounds]);
    expect(combined.totalAmount()).toBe(25);
    expect(combined.unitOf('cpu')).toEqual(CPUHR);
  });

  it('does not add pounds to hours', () => {
    expect(() => ProjectUsageReport.combine([pounds, nodeHours])).toThrow(
      'different units',
    );
  });

  it.each([
    ['user', () => buildTimeseriesOptions(pounds)],
    ['project', () => buildProjectTimeseriesOptions([pounds])],
  ])('draws the %s timeline in the currency', (_name, build) => {
    const options = build() as any;
    expect(options.series[0].data).toEqual([12.5]);
    expect(options.yAxis.name).toBe('Usage (GBP)');
    expect(options.yAxis.axisLabel.formatter).toBe('{value} GBP');
    const tooltip = options.tooltip.formatter([
      { axisValueLabel: '2026-08-01', seriesName: 'alice', value: 12.5 },
    ]);
    expect(tooltip).toContain('12.50 GBP');
    expect(tooltip).not.toContain('12.50 h');
  });

  it('draws a component in its own unit', () => {
    const options = buildTimeseriesOptions(pounds, 'cpu') as any;
    expect(options.series[0].data).toEqual([2]);
    expect(options.yAxis.name).toBe('Cpu (hours)');
  });

  it.each([
    ['user', () => buildPieOptions(pounds)],
    ['project', () => buildProjectPieOptions([pounds])],
  ])('draws the %s pie in the currency', (_name, build) => {
    const options = build() as any;
    expect(options.series[0].data[0].value).toBe(12.5);
    expect(options.tooltip.formatter).toBe('{b}: {c} GBP ({d}%)');
  });

  it('leaves hours as they were', () => {
    const timeline = buildTimeseriesOptions(nodeHours) as any;
    expect(timeline.series[0].data).toEqual([2]);
    expect(timeline.yAxis.name).toBe('Usage (hours)');
    expect((buildPieOptions(nodeHours) as any).tooltip.formatter).toBe(
      '{b}: {c} h ({d}%)',
    );
  });

  it('exports each figure in its unit', () => {
    const daily = sheet([pounds], 'Daily totals');
    expect(daily[0][1]).toBe('Total usage (GBP)');
    expect(daily[1][1]).toBe(12.5);
    expect(sheet([pounds], 'Monthly totals')[1][1]).toBe(12.5);
    expect(sheet([pounds], 'Usage by user')).toEqual([
      ['Date', 'alice', 'Total (GBP)'],
      ['2026-08-01', 12.5, 12.5],
    ]);
    expect(sheet([pounds], 'Comp cpu')).toEqual([
      ['Date', 'alice', 'Total (h)'],
      ['2026-08-01', 2, 2],
    ]);
  });
});
