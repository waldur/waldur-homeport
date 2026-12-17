import { describe, expect, it } from 'vitest';

import {
  countCharacters,
  getCharacterLimitError,
  getCharacterLimitHint,
  getFilesCountHint,
  getSelectionCountError,
  getQuestionTypeOptions,
  getSelectionCountHint,
  isAnswerCountMet,
} from './questionTypes';

const multiSelect = (limits: Record<string, unknown>) => ({
  question_type: 'multi_select',
  question_options: [{ uuid: 'aa' }, { uuid: 'bb' }, { uuid: 'cc' }],
  ...limits,
});

describe('getSelectionCountHint', () => {
  it.each([
    [{ max_selections: 2 }, 'Choose up to 2 options.'],
    [{ max_selections: 1 }, 'Choose up to one option.'],
    [{ min_selections: 2 }, 'Choose at least 2 options.'],
    [{ min_selections: 1, max_selections: 3 }, 'Choose 1 to 3 options.'],
    [{ min_selections: 2, max_selections: 2 }, 'Choose 2 options.'],
    [{ min_selections: 1, max_selections: 1 }, 'Choose one option.'],
  ])('describes %o', (limits, hint) => {
    expect(getSelectionCountHint(multiSelect(limits))).toBe(hint);
  });

  it('says nothing without counts or for another type', () => {
    expect(getSelectionCountHint(multiSelect({}))).toBeUndefined();
    expect(
      getSelectionCountHint({
        question_type: 'single_select',
        max_selections: 1,
      }),
    ).toBeUndefined();
  });
});

describe('getSelectionCountError', () => {
  it('refuses more options than the maximum, each counted once', () => {
    const question = multiSelect({ max_selections: 1 });
    expect(getSelectionCountError(question, ['aa', 'bb'])).toBe(
      'Choose at most one option.',
    );
    expect(getSelectionCountError(question, ['aa', 'AA'])).toBeUndefined();
    expect(getSelectionCountError(question, ['aa'])).toBeUndefined();
    expect(
      getSelectionCountError(multiSelect({ max_selections: 2 }), [
        'aa',
        'bb',
        'cc',
      ]),
    ).toBe('Choose at most 2 options.');
  });
});

describe('isAnswerCountMet', () => {
  it('needs the minimum of the question’s own options', () => {
    const question = multiSelect({ min_selections: 2 });
    expect(isAnswerCountMet(question, ['aa'])).toBe(false);
    expect(isAnswerCountMet(question, ['aa', 'gone'])).toBe(false);
    expect(isAnswerCountMet(question, ['aa', 'aa'])).toBe(false);
    expect(isAnswerCountMet(question, ['aa', 'bb'])).toBe(true);
  });

  it('needs the minimum of files', () => {
    const question = { question_type: 'multiple_files', min_files_count: 2 };
    expect(isAnswerCountMet(question, [{ name: 'a.pdf' }])).toBe(false);
    expect(
      isAnswerCountMet(question, [{ name: 'a.pdf' }, { name: 'b.pdf' }]),
    ).toBe(true);
    expect(getFilesCountHint(question)).toBe('Upload at least 2 files.');
  });

  it('needs nothing of a question without a minimum', () => {
    expect(isAnswerCountMet(multiSelect({}), [])).toBe(true);
    expect(isAnswerCountMet({ question_type: 'text_input' }, '')).toBe(true);
  });
});

describe('getQuestionTypeOptions', () => {
  it('offers Date and time as a question type', () => {
    expect(getQuestionTypeOptions()).toContainEqual({
      label: 'Date and time',
      value: 'datetime',
    });
  });
});

describe('rich text character limit', () => {
  const richText = (limit: number | null) => ({
    question_type: 'rich_text',
    rich_text_char_limit: limit,
  });

  it('counts characters as the server does, one per code point', () => {
    expect(countCharacters('abc')).toBe(3);
    expect(countCharacters('Šveits')).toBe(6);
    expect(countCharacters('a😀b')).toBe(3);
    expect(countCharacters(undefined)).toBe(0);
  });

  it('shows the count against the limit', () => {
    expect(getCharacterLimitHint(richText(10), 'abc')).toBe(
      '3 / 10 characters',
    );
    expect(getCharacterLimitHint(richText(10), undefined)).toBe(
      '0 / 10 characters',
    );
  });

  it('says nothing without a limit or for another type', () => {
    expect(getCharacterLimitHint(richText(null), 'abc')).toBeUndefined();
    expect(
      getCharacterLimitHint(
        { question_type: 'text_area', rich_text_char_limit: 5 },
        'abcdef',
      ),
    ).toBeUndefined();
    expect(getCharacterLimitError(richText(null), 'abc')).toBeUndefined();
  });

  it('refuses an answer longer than the limit, as the server does', () => {
    expect(getCharacterLimitError(richText(3), 'abc')).toBeUndefined();
    expect(getCharacterLimitError(richText(3), 'a😀b')).toBeUndefined();
    expect(getCharacterLimitError(richText(3), 'abcd')).toBe(
      'At most 3 characters.',
    );
  });
});
