import { describe, expect, it } from 'vitest';

import { ChecklistQuestion } from './ChecklistQuestionInput';
import {
  getComplianceCards,
  getComplianceParts,
  getQuestionStep,
} from './complianceCards';

const item = (
  uuid: string,
  question_type = 'text_input',
  extra: Partial<ChecklistQuestion> = {},
): ChecklistQuestion => ({
  uuid,
  description: uuid,
  question_type,
  required: false,
  ...extra,
});
const section = (uuid: string, extra = {}) => item(uuid, 'section', extra);
const title = (uuid: string, extra = {}) => item(uuid, 'title', extra);
const inSection = (uuid: string, parent: string, extra = {}) =>
  item(uuid, 'text_input', { section: parent, ...extra });
/** Shown only while `uuid` is answered "yes". */
const onlyIf = (uuid: string) => ({
  dependencies_info: {
    logic: 'and',
    conditions: [
      {
        question_uuid: uuid,
        question_description: uuid,
        operator: 'equals',
        required_value: 'yes',
      },
    ],
  },
});

const cardsOf = (
  questions: ChecklistQuestion[],
  values: Record<string, unknown> = {},
) =>
  getComplianceCards(
    getComplianceParts(questions),
    questions,
    values,
    'Form name',
  );
const titlesOf = (...args: Parameters<typeof cardsOf>) =>
  cardsOf(...args).map((card) => card.title);
const itemsOf = (card: { items: ChecklistQuestion[] }) =>
  card.items.map(({ uuid }) => uuid);

describe('the parts of a form', () => {
  it('has none without a section, titles or not', () => {
    expect(getComplianceParts([title('t'), item('a')])).toBeUndefined();
    expect(getComplianceParts([])).toBeUndefined();
    expect(getComplianceParts(undefined)).toBeUndefined();
  });

  it('finds the step a question is on', () => {
    const parts = getComplianceParts([
      item('a'),
      item('b'),
      section('S'),
      inSection('c', 'S'),
    ]);
    expect(getQuestionStep(parts, 'b')).toBe('step-compliance-a');
    expect(getQuestionStep(parts, 'c')).toBe('step-compliance-S');
    expect(getQuestionStep(parts, 'unknown')).toBeUndefined();
    expect(getQuestionStep(undefined, 'c')).toBe('step-compliance');
  });
});

describe('the cards of a form with sections', () => {
  it('has a card per section, in form order, with its help text', () => {
    const cards = cardsOf([
      section('S1', { user_guidance: 'About S1' }),
      section('S2'),
      inSection('b', 'S2'),
      // Placed after the second section, but a question of the first.
      inSection('a', 'S1'),
    ]);
    expect(cards.map(({ title, subtitle }) => [title, subtitle])).toEqual([
      ['S1', 'About S1'],
      ['S2', undefined],
    ]);
    expect(cards.map(itemsOf)).toEqual([['a'], ['b']]);
  });

  it('titles loose questions by their leading title, else by the form', () => {
    const cards = cardsOf([
      title('Intro', { user_guidance: 'Read this' }),
      item('a'),
      title('Later'),
      item('b'),
      section('S'),
      inSection('c', 'S'),
      item('d'),
    ]);
    expect(cards.map(({ title, subtitle }) => [title, subtitle])).toEqual([
      ['Intro', 'Read this'],
      ['S', undefined],
      ['Form name', undefined],
    ]);
    // Only the leading title moves to the header.
    expect(itemsOf(cards[0])).toEqual(['a', 'Later', 'b']);
  });

  it("falls back to the form's name while the leading title is hidden", () => {
    const questions = [
      title('Intro', onlyIf('a')),
      item('a'),
      section('S'),
      inSection('b', 'S'),
    ];
    expect(titlesOf(questions)).toEqual(['Form name', 'S']);
    expect(titlesOf(questions, { compliance_a: 'yes' })).toEqual([
      'Intro',
      'S',
    ]);
  });

  it('marks a title used before as continued, among the cards shown', () => {
    const questions = [item('a'), section('S'), inSection('b', 'S'), item('c')];
    expect(titlesOf(questions)).toEqual([
      'Form name',
      'S',
      'Form name (continued)',
    ]);
    const hiddenFirst = [
      item('a', 'text_input', onlyIf('c')),
      ...questions.slice(1),
    ];
    expect(titlesOf(hiddenFirst)).toEqual(['S', 'Form name']);
  });

  it('drops a section with its questions while its conditions hide it', () => {
    const questions = [
      item('a'),
      section('S', onlyIf('a')),
      inSection('b', 'S', { required: true }),
    ];
    expect(titlesOf(questions, { compliance_b: 'kept' })).toEqual([
      'Form name',
    ]);
    const shown = cardsOf(questions, {
      compliance_a: 'yes',
      compliance_b: 'kept',
    });
    expect(shown[1]).toMatchObject({ title: 'S', completed: true });
  });

  it('keeps text as a card without Progress, and drops an empty section', () => {
    const cards = cardsOf([
      title('Only a title'),
      section('Empty'),
      section('Help only', { user_guidance: 'Read this' }),
      section('Text'),
      item('i', 'instructions', { section: 'Text' }),
      section('S'),
      inSection('a', 'S'),
    ]);
    expect(cards.map((card) => [card.title, card.textOnly])).toEqual([
      ['Only a title', true],
      ['Help only', true],
      ['Text', true],
      ['S', false],
    ]);
  });
});

describe('the completion of a card', () => {
  const questions = [
    section('S1'),
    inSection('a', 'S1', { required: true }),
    inSection('b', 'S1'),
    section('S2'),
    inSection('c', 'S2'),
    inSection('d', 'S2', { required: true, ...onlyIf('c') }),
  ];
  const stateOf = (values: Record<string, unknown>) =>
    cardsOf(questions, values).map((card) => [card.required, card.completed]);

  it('counts only its own required questions', () => {
    expect(stateOf({})[0]).toEqual([true, false]);
    expect(stateOf({ compliance_a: 'x' })[0]).toEqual([true, true]);
  });

  it('waits for an answer its field refuses', () => {
    const [first] = getComplianceCards(
      getComplianceParts(questions),
      questions,
      { compliance_a: 'x', compliance_b: 'y' },
      'Form name',
      { compliance_b: 'Not a number' },
    );
    expect(first.completed).toBe(false);
  });

  it('is optional while its required question is hidden', () => {
    expect(stateOf({ compliance_c: 'no' })[1]).toEqual([false, false]);
    expect(stateOf({ compliance_c: 'yes' })[1]).toEqual([true, false]);
    expect(stateOf({ compliance_c: 'yes', compliance_d: 'x' })[1]).toEqual([
      true,
      true,
    ]);
  });
});
