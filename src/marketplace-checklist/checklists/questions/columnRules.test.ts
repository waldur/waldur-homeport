import { describe, expect, it } from 'vitest';

import {
  canTotalColumn,
  getGroupChildren,
  toColumnRulesBody,
} from './columnRules';

const GROUP = '0123456789abcdef0123456789abcdef';
const SHARE = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
const TECH = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const NOTE = '11111111222233334444555555555555';

const children = [
  {
    uuid: SHARE,
    description: 'Share',
    question_type: 'number',
    parent: GROUP,
    min_value: '0',
  },
  {
    uuid: TECH,
    description: 'Technology',
    question_type: 'single_select',
    parent: GROUP,
  },
  {
    uuid: NOTE,
    description: 'Note',
    question_type: 'text_area',
    parent: GROUP,
  },
];

describe('getGroupChildren', () => {
  it('finds the questions of the group, whatever the UUID spelling', () => {
    const questions = [
      ...children,
      { uuid: 'x', description: 'Elsewhere', parent: null },
    ];
    expect(
      getGroupChildren(questions, '01234567-89ab-cdef-0123-456789abcdef'),
    ).toHaveLength(3);
    expect(getGroupChildren(questions, undefined)).toEqual([]);
  });
});

describe('canTotalColumn', () => {
  it('needs a number question with a minimum of at least 0', () => {
    expect(canTotalColumn(children[0])).toBe(true);
    expect(canTotalColumn({ ...children[0], min_value: null })).toBe(false);
    expect(canTotalColumn({ ...children[0], min_value: '-1' })).toBe(false);
    expect(canTotalColumn(children[1])).toBe(false);
  });
});

describe('toColumnRulesBody', () => {
  it('sends the rules in hex, with numbers for limits', () => {
    expect(
      toColumnRulesBody(
        {
          column_totals: [
            {
              question: 'f0e1d2c3-b4a5-9687-7869-5a4b3c2d1e0f',
              max: '100',
            },
          ],
          unique_columns: [TECH],
        },
        children,
      ),
    ).toEqual({
      column_totals: [{ question: SHARE, max: 100, exact: false }],
      unique_columns: [TECH],
    });
  });

  it('leaves out rules on questions no longer fitting the group', () => {
    expect(
      toColumnRulesBody(
        {
          column_totals: [
            { question: TECH, max: 1 },
            { question: 'gone', max: 1 },
          ],
          unique_columns: [NOTE, 'gone', TECH, TECH],
        },
        children,
      ),
    ).toEqual({ column_totals: [], unique_columns: [TECH] });
  });

  it('clears the rules with empty lists', () => {
    expect(toColumnRulesBody({}, children)).toEqual({
      column_totals: [],
      unique_columns: [],
    });
  });

  it('sends the rules as they are without the group questions', () => {
    expect(
      toColumnRulesBody({
        column_totals: [{ question: SHARE, max: 5, exact: true }],
        unique_columns: [TECH],
      }),
    ).toEqual({
      column_totals: [{ question: SHARE, max: 5, exact: true }],
      unique_columns: [TECH],
    });
  });
});
