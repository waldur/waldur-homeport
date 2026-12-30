import { describe, expect, it } from 'vitest';

import { FeedbackReport } from '../types';

import {
  EXPORT_DEFAULTS,
  getExportFileName,
  getExportRequest,
} from './exportReports';

const report = (uuid: string, extra: Partial<FeedbackReport> = {}) =>
  ({ uuid, state: 'new', tags: [], comment: '', ...extra }) as FeedbackReport;

describe('getExportRequest', () => {
  it('sends the picked reports by uuid, with the server defaults', () => {
    expect(
      getExportRequest(EXPORT_DEFAULTS, { rows: [report('a'), report('b')] }),
    ).toEqual({
      body: {
        uuids: ['a', 'b'],
        author: 'pseudonym',
        organizations: 'pseudonym',
        comment: 'scrub',
        screenshots: 'shareable',
        timestamps: 'date',
        triage_fields: [],
        sentry_event_id: false,
      },
    });
  });

  it('sends the filters as the query, and only the ticked triage fields', () => {
    const request = getExportRequest(
      { ...EXPORT_DEFAULTS, internal_note: true, resolution_message: true },
      { filter: { state: ['new'], query: 'table' } },
    );
    expect(request.query).toEqual({ state: ['new'], query: 'table' });
    expect(request.body.uuids).toBeUndefined();
    expect(request.body.triage_fields).toEqual([
      'internal_note',
      'resolution_message',
    ]);
  });
});

describe('getExportFileName', () => {
  it('names the zip by the day', () => {
    expect(getExportFileName(new Date('2026-12-21T10:00:00Z'))).toBe(
      'feedback-reports-2026-12-21.zip',
    );
  });
});
