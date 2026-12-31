import { describe, expect, it } from 'vitest';

import { ProjectUsageReport } from './ProjectUsageReport';
import { splitUsageReports } from './unreadableReports';

const day = {
  is_complete: true,
  reports: { alice: { seconds: 3600 } },
  components: { cpu: { alice: { seconds: 60 } } },
  user_job_counts: { alice: 1 },
  num_jobs: 1,
};
const report = {
  project: 'a.portal',
  users: { 'alice.a.portal': 'alice' },
  reports: { '2026-08-01': day },
  usage_unit: { name: 'GBP', counts_per_unit: 1_000_000 },
};
const withDay = (changes: object) => ({
  ...report,
  reports: { ...report.reports, '2026-08-02': { ...day, ...changes } },
});

const isReadable = (json: unknown) =>
  splitUsageReports([
    ProjectUsageReport.fromApiResponse({ report: json } as any),
  ]).readable.length === 1;

describe('splitUsageReports', () => {
  it.each([
    ['a full report', report],
    ['one without a unit', { ...report, usage_unit: undefined }],
    ['one without days', { ...report, reports: {} }],
    ['one without users', { ...report, users: undefined }],
    [
      'a day with only its usage',
      { ...report, reports: { '2026-08-01': { reports: {} } } },
    ],
  ])('keeps %s', (_, json) => {
    expect(isReadable(json)).toBe(true);
  });

  it.each([
    ['nothing', null],
    ['no days field', { project: 'a.portal', users: {} }],
    ['an empty day', withDay({ reports: null })],
    ['text for a figure', withDay({ reports: { alice: { seconds: 'bad' } } })],
    ['no figure', withDay({ reports: { alice: {} } })],
    [
      'text in a component',
      withDay({ components: { cpu: { alice: { seconds: '1' } } } }),
    ],
    ['text for a job count', withDay({ user_job_counts: { alice: 'one' } })],
    ['a unit without a size', { ...report, usage_unit: { name: 'GBP' } }],
  ])('leaves out one with %s', (_, json) => {
    expect(isReadable(json)).toBe(false);
  });
});
