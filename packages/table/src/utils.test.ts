import { afterEach, describe, expect, it } from 'vitest';
import { LanguageUtilsService } from 'waldur-i18n-runtime';

import { DASH_ESCAPE_CODE } from './constants';
import {
  getId,
  getNoResultMessage,
  getNoResultTitle,
  mergeColumnPositions,
  renderFieldOrDash,
} from './utils';

describe('renderFieldOrDash', () => {
  it.each([undefined, null, '', [], false, NaN])(
    'shows a dash for %j',
    (field) => {
      expect(renderFieldOrDash(field)).toBe(DASH_ESCAPE_CODE);
    },
  );

  it.each([0, 'root', ['a'], true])('keeps %j', (field) => {
    expect(renderFieldOrDash(field)).toBe(field);
  });
});

describe('getId', () => {
  it('keys a row by its uuid, then pk, then position', () => {
    expect(getId({ uuid: 'u1', pk: 7 }, 3)).toBe('u1');
    expect(getId({ pk: 7 }, 3)).toBe(7);
    expect(getId({ name: 'x' }, 3)).toBe(3);
  });

  it("keys a row by the table's rowKey when the row has one", () => {
    // A job keeps its expanded state when a new job comes in above it.
    expect(getId({ job_id: '91' }, 0, 'job_id')).toBe('91');
    expect(getId({ name: 'x' }, 2, 'job_id')).toBe(2);
  });
});

describe('mergeColumnPositions', () => {
  it('returns the same positions when the ids have not changed', () => {
    const positions = ['b', 'a'];
    expect(mergeColumnPositions(positions, ['a', 'b'])).toBe(positions);
  });

  it('places a new id after the id that precedes it in the columns', () => {
    expect(mergeColumnPositions(['c', 'a', 'b'], ['a', 'd', 'b', 'c'])).toEqual(
      ['c', 'a', 'd', 'b'],
    );
  });

  it('places a new first column first, and consecutive new ids in order', () => {
    expect(mergeColumnPositions(['b', 'a'], ['x', 'a', 'y', 'z', 'b'])).toEqual(
      ['x', 'b', 'a', 'y', 'z'],
    );
  });

  it('drops ids that are no longer among the columns', () => {
    expect(mergeColumnPositions(['c', 'a', 'b'], ['a', 'c'])).toEqual([
      'c',
      'a',
    ]);
  });

  it('starts from the columns when there are no positions yet', () => {
    expect(mergeColumnPositions([], ['a', 'b'])).toEqual(['a', 'b']);
  });
});

describe('empty state', () => {
  afterEach(() => {
    LanguageUtilsService.currentLanguage = undefined;
  });

  it('writes the rows in lower case inside an English sentence', () => {
    LanguageUtilsService.currentLanguage = { code: 'en', label: 'English' };
    expect(getNoResultTitle({ verboseName: 'Validation runs' })).toBe(
      'No validation runs found',
    );
    expect(
      getNoResultMessage({ query: 'x', verboseName: 'Validation runs' }),
    ).toBe('Your search "x" did not match any validation runs.');
  });

  it('keeps the capital of a German noun', () => {
    LanguageUtilsService.currentLanguage = { code: 'de', label: 'Deutsch' };
    expect(getNoResultTitle({ verboseName: 'DR-Vorgänge' })).toBe(
      'No DR-Vorgänge found',
    );
    expect(getNoResultTitle({ verboseName: 'Phasen', hasFilter: true })).toBe(
      'No Phasen found matching current filters',
    );
  });
});
