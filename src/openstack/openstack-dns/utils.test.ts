import { describe, expect, it } from 'vitest';

import {
  getZoneDeletionNote,
  recordsToText,
  textToRecords,
  validateRecordSetEditable,
  validateRecordsText,
  validateZoneOwned,
} from './utils';

const ctx = (resource) => ({ resource, user: {} as any });

describe('DNS record text', () => {
  it('splits one record per line and drops blanks', () => {
    expect(textToRecords(' 192.0.2.1\n\n192.0.2.2 \n')).toEqual([
      '192.0.2.1',
      '192.0.2.2',
    ]);
  });

  it('joins records one per line', () => {
    expect(recordsToText(['a', 'b'])).toBe('a\nb');
  });

  it('requires at least one record', () => {
    expect(validateRecordsText('  \n ')).toBeTruthy();
    expect(validateRecordsText('192.0.2.1')).toBeUndefined();
  });
});

describe('DNS validators', () => {
  it('allows only the owner to change a zone', () => {
    expect(validateZoneOwned(ctx({ is_owned: true }))).toBeUndefined();
    expect(validateZoneOwned(ctx({ is_owned: false }))).toBeTruthy();
  });

  it('refuses managed and foreign recordsets', () => {
    expect(
      validateRecordSetEditable(ctx({ is_managed: true, is_editable: false })),
    ).toBeTruthy();
    expect(
      validateRecordSetEditable(ctx({ is_managed: false, is_editable: false })),
    ).toBeTruthy();
    expect(
      validateRecordSetEditable(ctx({ is_managed: false, is_editable: true })),
    ).toBeUndefined();
  });
});

describe('Zone deletion note', () => {
  it('gives the number of records deleted with the zone', () => {
    expect(getZoneDeletionNote({ recordset_count: 5 } as any)).toBe(
      'All 5 of its records are deleted with it.',
    );
    expect(getZoneDeletionNote({ recordset_count: 1 } as any)).toBe(
      'Its 1 record is deleted with it.',
    );
  });
});
