import { describe, expect, it } from 'vitest';

import {
  columnTotal,
  comparableAnswer,
  findDuplicateCells,
  getColumnRules,
  getColumnTotals,
  meetsColumnRules,
  toHexUuid,
} from './groupColumnRules';

const TECH = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const SHARE = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
const NOTE = '0123456789abcdef0123456789abcdef';
const OTHER = '11111111222233334444555555555555';
const AI = '99999999888877776666555555555555';

const columns = [
  { uuid: TECH, description: 'Technology', question_type: 'single_select' },
  { uuid: SHARE, description: 'Share (%)', question_type: 'number' },
  { uuid: NOTE, description: 'Note', question_type: 'text_area' },
];

const rules = {
  column_totals: [{ question: SHARE, max: 100 }],
  unique_columns: [TECH],
};

describe('toHexUuid', () => {
  it('reads a UUID dashed or in hex, in any case', () => {
    expect(toHexUuid('A1B2C3D4-E5F6-0718-293A-4B5C6D7E8F90')).toBe(TECH);
    expect(toHexUuid(TECH)).toBe(TECH);
    expect(toHexUuid('Other')).toBeUndefined();
    expect(toHexUuid(5)).toBeUndefined();
  });
});

describe('getColumnRules', () => {
  it('keeps only rules on fitting questions of the group', () => {
    const { totals, unique } = getColumnRules(
      {
        column_totals: [
          { question: SHARE, max: 100 },
          // Not a number question, and not a question of the group.
          { question: TECH, max: 1 },
          { question: OTHER, max: 1 },
        ],
        // A text area does not compare as a value.
        unique_columns: [TECH, NOTE, OTHER],
      },
      columns,
    );
    expect(totals.map((rule) => rule.column.uuid)).toEqual([SHARE]);
    expect(unique.map((column) => column.uuid)).toEqual([TECH]);
  });

  it('matches a rule written with dashes', () => {
    const dashed = 'f0e1d2c3-b4a5-9687-7869-5a4b3c2d1e0f';
    const { totals } = getColumnRules(
      { column_totals: [{ question: dashed, max: 10 }] },
      columns,
    );
    expect(totals).toHaveLength(1);
  });

  it('has no rules without the settings', () => {
    expect(getColumnRules({}, columns)).toEqual({ totals: [], unique: [] });
  });
});

describe('columnTotal', () => {
  it('sums the numbers of the column, leaving out blanks and non-numbers', () => {
    const rows = [
      { [SHARE]: 30 },
      { [SHARE]: '20.5' },
      { [SHARE]: '' },
      { [SHARE]: null },
      { [SHARE]: true },
      { [SHARE]: 'abc' },
      {},
    ];
    expect(columnTotal(rows, columns[1])).toBe('50.5');
  });

  it('adds decimals as people do', () => {
    const rows = [{ [SHARE]: 33.3 }, { [SHARE]: 33.3 }, { [SHARE]: 33.4 }];
    expect(columnTotal(rows, columns[1])).toBe('100');
  });
});

describe('exact sums, as the backend adds Decimals', () => {
  const exactRules = {
    column_totals: [{ question: SHARE, max: 100, exact: true }],
  };

  it('does not round thirds up to the exact total', () => {
    const third = { [SHARE]: '33.33333333333333' };
    const [state] = getColumnTotals(exactRules, columns, [third, third, third]);
    expect(state).toMatchObject({ total: '99.99999999999999', short: true });
  });

  it('tells a total just above its limit', () => {
    const [state] = getColumnTotals(rules, columns, [
      { [SHARE]: 100 },
      { [SHARE]: '1e-13' },
    ]);
    expect(state.over).toBe(true);
  });
});

describe('getColumnTotals', () => {
  it('tells a total above its limit', () => {
    const [state] = getColumnTotals(rules, columns, [
      { [SHARE]: 70 },
      { [SHARE]: 70 },
    ]);
    expect(state).toMatchObject({ total: '140', max: '100', over: true });
  });

  it('tells an exact total not met, a draft may fall short', () => {
    const exact = {
      column_totals: [{ question: SHARE, max: 100, exact: true }],
    };
    expect(getColumnTotals(exact, columns, [{ [SHARE]: 60 }])[0]).toMatchObject(
      { over: false, short: true },
    );
    expect(
      getColumnTotals(exact, columns, [{ [SHARE]: 60 }, { [SHARE]: 40 }])[0],
    ).toMatchObject({ over: false, short: false });
  });
});

describe('comparableAnswer', () => {
  it('compares options by UUID, alone or in a list', () => {
    const dashed = '11111111-2222-3333-4444-555555555555';
    expect(comparableAnswer('single_select', [OTHER])).toBe(
      comparableAnswer('single_select', dashed),
    );
    expect(comparableAnswer('multi_select', [AI, OTHER])).toBe(
      comparableAnswer('multi_select', [OTHER, AI]),
    );
    expect(comparableAnswer('multi_select', [AI])).not.toBe(
      comparableAnswer('multi_select', [AI, OTHER]),
    );
  });

  it('compares numbers and years by value', () => {
    expect(comparableAnswer('number', '1.50')).toBe(
      comparableAnswer('number', 1.5),
    );
    expect(comparableAnswer('year', '2026')).toBe(
      comparableAnswer('year', 2026),
    );
  });

  it('compares dates by the day they name', () => {
    expect(comparableAnswer('date', '2026-01-05')).toBe(
      comparableAnswer('date', '2026-01-05T10:00:00'),
    );
    expect(comparableAnswer('date', 'Jan 5 2026')).toBe(
      comparableAnswer('date', '2026-01-05'),
    );
  });

  it('compares text without case, Unicode variants or runs of spaces', () => {
    expect(comparableAnswer('text_input', '  Quantum   Annealing ')).toBe(
      comparableAnswer('text_input', 'quantum annealing'),
    );
    expect(comparableAnswer('text_input', 'Straße')).toBe(
      comparableAnswer('text_input', 'STRASSE'),
    );
    // NFKC: a full-width letter is the letter.
    expect(comparableAnswer('text_input', 'ＡＩ')).toBe(
      comparableAnswer('text_input', 'ai'),
    );
  });

  it('folds case as Python does', () => {
    // Dotless ı is its own letter there; capital ẞ folds to ss.
    expect(comparableAnswer('text_input', 'Kırk')).not.toBe(
      comparableAnswer('text_input', 'Kirk'),
    );
    expect(comparableAnswer('text_input', 'STRAẞE')).toBe(
      comparableAnswer('text_input', 'strasse'),
    );
    // Python splits on the information separators and NEL as well.
    expect(comparableAnswer('text_input', 'a\x1cb\x85c')).toBe(
      comparableAnswer('text_input', 'a b c'),
    );
  });

  it('compares numbers exactly, as Decimal does', () => {
    expect(comparableAnswer('number', '1.0')).toBe(
      comparableAnswer('number', 1),
    );
    expect(comparableAnswer('number', '0.30000000000000001')).not.toBe(
      comparableAnswer('number', '0.3'),
    );
  });
});

describe('findDuplicateCells', () => {
  it('flags each row repeating an earlier answer, naming the first', () => {
    const rows = [
      { [TECH]: [OTHER] },
      { [TECH]: [AI] },
      { [TECH]: OTHER },
      { [TECH]: [OTHER] },
    ];
    expect(
      findDuplicateCells(rules, columns, rows).map(({ row, first }) => [
        row,
        first,
      ]),
    ).toEqual([
      [3, 1],
      [4, 1],
    ]);
  });

  it('never flags empty cells', () => {
    const rows = [{ [TECH]: [] }, { [TECH]: null }, {}, { [TECH]: '' }];
    expect(findDuplicateCells(rules, columns, rows)).toEqual([]);
  });
});

describe('meetsColumnRules', () => {
  it('holds rows to every rule', () => {
    expect(
      meetsColumnRules(rules, columns, [
        { [TECH]: [OTHER], [SHARE]: 70 },
        { [TECH]: [AI], [SHARE]: 30 },
      ]),
    ).toBe(true);
    expect(
      meetsColumnRules(rules, columns, [
        { [TECH]: [OTHER], [SHARE]: 70 },
        { [TECH]: [OTHER], [SHARE]: 30 },
      ]),
    ).toBe(false);
    expect(
      meetsColumnRules(rules, columns, [
        { [TECH]: [OTHER], [SHARE]: 70 },
        { [TECH]: [AI], [SHARE]: 70 },
      ]),
    ).toBe(false);
  });

  it('keeps groups without rules as they were', () => {
    expect(
      meetsColumnRules({}, columns, [{ [TECH]: [OTHER] }, { [TECH]: [OTHER] }]),
    ).toBe(true);
  });
});
