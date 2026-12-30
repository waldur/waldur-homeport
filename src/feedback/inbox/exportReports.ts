import type {
  FeedbackExportAuthorEnum,
  FeedbackExportCommentEnum,
  FeedbackExportOrganizationsEnum,
  FeedbackExportScreenshotsEnum,
  FeedbackExportTimestampsEnum,
  FeedbackExportTriageFieldEnum,
  FeedbackReportExportRequest,
  FeedbackReportsExportData,
} from 'waldur-js-client';

import { FeedbackReport } from '../types';

/** As many reports as the server puts in one package. */
export const MAX_EXPORT = 500;

/** The reports to export: the picked ones, or all that match the filters. */
export type ExportSelection =
  { rows: FeedbackReport[] } | { filter: FeedbackReportsExportData['query'] };

export interface ExportFormValues {
  author: FeedbackExportAuthorEnum;
  organizations: FeedbackExportOrganizationsEnum;
  comment: FeedbackExportCommentEnum;
  screenshots: FeedbackExportScreenshotsEnum;
  timestamps: FeedbackExportTimestampsEnum;
  internal_note: boolean;
  assignee: boolean;
  resolution_message: boolean;
  sentry_event_id: boolean;
}

/** The server's defaults: nothing beyond what is safe to share. */
export const EXPORT_DEFAULTS: ExportFormValues = {
  author: 'pseudonym',
  organizations: 'pseudonym',
  comment: 'scrub',
  screenshots: 'shareable',
  timestamps: 'date',
  internal_note: false,
  assignee: false,
  resolution_message: false,
  sentry_event_id: false,
};

const TRIAGE_FIELDS: FeedbackExportTriageFieldEnum[] = [
  'internal_note',
  'assignee',
  'resolution_message',
];

export const getExportRequest = (
  values: ExportFormValues,
  selection: ExportSelection,
): Pick<FeedbackReportsExportData, 'body' | 'query'> => {
  const body: FeedbackReportExportRequest = {
    author: values.author,
    organizations: values.organizations,
    comment: values.comment,
    screenshots: values.screenshots,
    timestamps: values.timestamps,
    triage_fields: TRIAGE_FIELDS.filter((field) => values[field]),
    sentry_event_id: values.sentry_event_id,
  };
  return 'rows' in selection
    ? { body: { ...body, uuids: selection.rows.map((row) => row.uuid) } }
    : { body, query: selection.filter };
};

export const getExportFileName = (date = new Date()) =>
  `feedback-reports-${date.toISOString().slice(0, 10)}.zip`;
