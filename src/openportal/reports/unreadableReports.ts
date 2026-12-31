import { ProjectUsageReport } from './ProjectUsageReport';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An absent record is fine: these fields are optional in a report. */
const everyValue = (
  record: unknown,
  check: (value: unknown) => boolean,
): boolean =>
  record == null || (isRecord(record) && Object.values(record).every(check));

const isFigure = (value: unknown) => Number.isFinite(value);

const isUsage = (value: unknown) => isRecord(value) && isFigure(value.seconds);

const isUnit = (value: unknown) =>
  value == null ||
  (isRecord(value) &&
    typeof value.name === 'string' &&
    isFigure(value.counts_per_unit));

const isDay = (value: unknown) =>
  isRecord(value) &&
  isRecord(value.reports) &&
  everyValue(value.reports, isUsage) &&
  everyValue(value.components, (byUser) =>
    isRecord(byUser) ? everyValue(byUser, isUsage) : false,
  ) &&
  everyValue(value.user_job_counts, isFigure) &&
  everyValue(value.user_wait_seconds, isFigure) &&
  (value.num_jobs == null || isFigure(value.num_jobs)) &&
  (value.total_wait_seconds == null || isFigure(value.total_wait_seconds));

/**
 * The API returns a stored report it cannot read as it is, so its shape is
 * not a given. One bad figure would turn every total it is added to into NaN.
 */
const isReadable = (json: unknown): boolean =>
  isRecord(json) &&
  typeof json.project === 'string' &&
  everyValue(json.users, (user) => typeof user === 'string') &&
  isRecord(json.reports) &&
  everyValue(json.reports, isDay) &&
  isUnit(json.usage_unit) &&
  everyValue(json.component_units, isUnit);

export const splitUsageReports = (reports: ProjectUsageReport[]) => {
  const readable: ProjectUsageReport[] = [];
  const unreadable: ProjectUsageReport[] = [];
  for (const report of reports) {
    (isReadable(report.apiItem.report) ? readable : unreadable).push(report);
  }
  return { readable, unreadable };
};
