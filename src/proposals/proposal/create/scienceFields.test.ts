import { describe, expect, it } from 'vitest';

import {
  formatScienceFields,
  parseShare,
  primaryScienceFieldIndex,
  scienceFieldsTotal,
  toScienceFieldRows,
  toScienceFieldsBody,
} from './scienceFields';

describe('scienceFields', () => {
  it('totals the shares of the rows that will be saved', () => {
    expect(
      scienceFieldsTotal([
        { sub_domain: 'a', share: 60 },
        { sub_domain: 'b', share: '' },
        { sub_domain: 'c', share: 30 },
        // No sub-domain yet: not saved, so not counted.
        { sub_domain: null, share: 10 },
      ]),
    ).toBe(90);
    expect(scienceFieldsTotal([])).toBe(0);
  });

  it('picks the largest share as primary, the first listed on a tie', () => {
    expect(
      primaryScienceFieldIndex([
        { sub_domain: 'a', share: 20 },
        { sub_domain: 'b', share: 50 },
      ]),
    ).toBe(1);
    expect(
      primaryScienceFieldIndex([
        { sub_domain: 'a', share: 40 },
        { sub_domain: 'b', share: 40 },
        { sub_domain: 'c', share: 20 },
      ]),
    ).toBe(0);
    expect(primaryScienceFieldIndex([])).toBe(-1);
  });

  it('never makes an unfinished row primary', () => {
    expect(
      primaryScienceFieldIndex([
        { sub_domain: null, share: 80 },
        { sub_domain: 'a', share: 20 },
      ]),
    ).toBe(1);
    expect(primaryScienceFieldIndex([{ sub_domain: null, share: 80 }])).toBe(
      -1,
    );
  });

  it('sends only the rows with a sub-domain and a share, in order', () => {
    expect(
      toScienceFieldsBody([
        { sub_domain: 'b', share: 70 },
        { sub_domain: null, share: 30 },
        { sub_domain: 'a', share: '' },
        { sub_domain: 'c', share: 30 },
      ]),
    ).toEqual([
      { sub_domain: 'b', share: 70 },
      { sub_domain: 'c', share: 30 },
    ]);
    expect(toScienceFieldsBody(undefined)).toEqual([]);
  });

  it('reads a typed share as a whole percentage', () => {
    expect(parseShare('33.7')).toBe(33);
    expect(parseShare('40')).toBe(40);
    expect(parseShare('')).toBe('');
    expect(parseShare('abc')).toBe('');
  });

  it('turns stored fields into form rows and a line of text', () => {
    const fields = [
      {
        sub_domain: 's1',
        share: 60,
        sub_domain_name: 'Astrophysics',
        sub_domain_code: '1.3',
        domain_uuid: 'd1',
        domain_name: 'Physics',
        is_primary: true,
      },
      {
        sub_domain: 's2',
        share: 40,
        sub_domain_name: 'Materials',
        sub_domain_code: '2.1',
        domain_uuid: 'd2',
        domain_name: 'Chemistry',
        is_primary: false,
      },
    ];
    expect(toScienceFieldRows(fields)).toEqual([
      { sub_domain: 's1', share: 60 },
      { sub_domain: 's2', share: 40 },
    ]);
    expect(formatScienceFields(fields)).toBe(
      'Physics › Astrophysics 60%; Chemistry › Materials 40%',
    );
    expect(formatScienceFields(null)).toBe('');
  });
});
