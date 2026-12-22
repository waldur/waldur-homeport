import { describe, expect, it } from 'vitest';

import {
  applyPlacements,
  applyPlacing,
  buildOutline,
  containerOf,
  FormQuestion,
  layoutOf,
  moveTo,
  placeAt,
  PlacedQuestion,
  placementsOf,
  positionOf,
  ROOT,
  samePlacements,
  sameQuestions,
  stepMove,
} from './outline';

const question = (
  uuid: string,
  question_type: string,
  order: number,
  extra: Partial<FormQuestion> = {},
) =>
  ({
    uuid,
    url: `/questions/${uuid}/`,
    description: uuid,
    question_type,
    required: false,
    order,
    parent: null,
    section: null,
    has_answers: false,
    ...extra,
  }) as FormQuestion;

const QUESTIONS = [
  question('intro', 'title', 1),
  question('team', 'section', 2),
  question('lead', 'text_input', 3, { section: 'team' }),
  question('budget', 'section', 4),
  question('total', 'number', 5),
  question('partners', 'repeating_group', 6),
  question('partner', 'text_input', 1, { parent: 'partners' }),
];

const layout = () => layoutOf(buildOutline(QUESTIONS));

describe('outline layout', () => {
  it('lists the top-level rows and each section’s questions', () => {
    expect(layout()).toEqual({
      root: ['intro', 'team', 'budget', 'total', 'partners'],
      sections: { team: ['lead'], budget: [] },
    });
  });

  it('lists the order applicants see, sections followed by theirs', () => {
    expect(placementsOf(layout())).toEqual([
      { uuid: 'intro', section: null },
      { uuid: 'team', section: null },
      { uuid: 'lead', section: 'team' },
      { uuid: 'budget', section: null },
      { uuid: 'total', section: null },
      { uuid: 'partners', section: null },
    ]);
  });

  it('moves a question into a section, between sections and out of one', () => {
    let moved = moveTo(layout(), 'total', 'budget', 0);
    expect(moved.sections.budget).toEqual(['total']);
    expect(moved.root).not.toContain('total');

    moved = moveTo(moved, 'lead', 'budget', 0);
    expect(moved.sections).toEqual({ team: [], budget: ['lead', 'total'] });

    moved = moveTo(moved, 'lead', ROOT, 0);
    expect(moved.root[0]).toBe('lead');
    expect(moved.sections.budget).toEqual(['total']);
  });

  it('moves a section with its questions and never into another', () => {
    const moved = moveTo(layout(), 'team', ROOT, 4);
    expect(placementsOf(moved).slice(-2)).toEqual([
      { uuid: 'team', section: null },
      { uuid: 'lead', section: 'team' },
    ]);
    expect(moveTo(layout(), 'team', 'budget', 0)).toEqual(layout());
  });

  it('compares placements and applies them to the questions', () => {
    const placements = placementsOf(moveTo(layout(), 'total', 'team', 1));
    expect(samePlacements(placements, placementsOf(layout()))).toBe(false);
    expect(samePlacements(placements, [...placements])).toBe(true);

    const applied = applyPlacements(QUESTIONS, placements);
    const total = applied.find((item) => item.uuid === 'total');
    expect(total).toMatchObject({ order: 4, section: 'team' });
    // A group's column keeps its place in the group.
    expect(applied.find((item) => item.uuid === 'partner').order).toBe(1);
  });

  it('tells a layout with other questions from one moved', () => {
    const moved = moveTo(layout(), 'total', 'team', 1);
    expect(sameQuestions(moved, layout())).toBe(true);
    const added = layoutOf(
      buildOutline([...QUESTIONS, question('new', 'number', 9)]),
    );
    expect(sameQuestions(added, layout())).toBe(false);
  });
});

describe('keyboard moves', () => {
  it('steps a question through every gap, into an empty section too', () => {
    let moved = layout();
    const visited = [];
    for (let step = 0; step < 4; step++) {
      moved = stepMove(moved, 'intro', 1);
      visited.push(placementsOf(moved).find((p) => p.uuid === 'intro'));
    }
    // Before and after lead in team, between team and budget, into budget.
    expect(visited.map((p) => p.section)).toEqual([
      'team',
      'team',
      null,
      'budget',
    ]);
    expect(moved.sections.budget).toEqual(['intro']);
    // And back up, out of the section.
    expect(containerOf(stepMove(moved, 'intro', -1), 'intro')).toBe(ROOT);
  });

  it('steps a section only between top-level rows', () => {
    expect(stepMove(layout(), 'team', 1).root).toEqual([
      'intro',
      'budget',
      'team',
      'total',
      'partners',
    ]);
    expect(stepMove(layout(), 'intro', -1)).toEqual(layout());
  });
});

describe('question positions', () => {
  const NEW: PlacedQuestion = {
    uuid: 'new',
    question_type: 'text_input',
    section: null,
    parent: null,
  };
  const ordered = (questions: FormQuestion[]) =>
    placementsOf(layoutOf(buildOutline(questions))).map((item) => item.uuid);

  it('counts a question among its own rows, from 1', () => {
    const at = (uuid: string) =>
      positionOf(
        QUESTIONS,
        QUESTIONS.find((item) => item.uuid === uuid),
      );
    expect(at('intro')).toBe(1);
    expect(at('total')).toBe(4);
    // A section's questions, and a group's columns, count from 1 in it.
    expect(at('lead')).toBe(1);
    expect(at('partner')).toBe(1);
  });

  it('counts by where a question is shown, not by its stored number', () => {
    // A form never reordered: numbers repeat and skip.
    const unnumbered = [
      question('a', 'text_input', 2),
      question('b', 'text_input', 2),
      question('c', 'text_input', 7),
    ];
    expect(unnumbered.map((item) => positionOf(unnumbered, item))).toEqual([
      1, 2, 3,
    ]);
  });

  it('places a question being added after the rows it joins', () => {
    expect(positionOf(QUESTIONS, NEW)).toBe(6);
    expect(positionOf(QUESTIONS, { ...NEW, section: 'team' })).toBe(2);
    expect(positionOf(QUESTIONS, { ...NEW, section: 'budget' })).toBe(1);
  });

  it('puts a new question in between, the others moving down', () => {
    const placing = placeAt(QUESTIONS, NEW, 2);
    expect(placing.kind).toBe('layout');
    const placed = applyPlacing(QUESTIONS, NEW, placing);
    expect(ordered(placed)).toEqual([
      'intro',
      'new',
      'team',
      'lead',
      'budget',
      'total',
      'partners',
    ]);
    expect(positionOf(placed, NEW)).toBe(2);
    expect(
      positionOf(
        placed,
        placed.find((q) => q.uuid === 'team'),
      ),
    ).toBe(3);
  });

  it('moves a saved question whatever number it was saved with', () => {
    // Saved with the place asked for as its number, which ties with team.
    const total = { ...QUESTIONS.find((q) => q.uuid === 'total'), order: 2 };
    const placed = applyPlacing(QUESTIONS, total, placeAt(QUESTIONS, total, 2));
    expect(ordered(placed).slice(0, 3)).toEqual(['intro', 'total', 'team']);
    expect(positionOf(placed, total)).toBe(2);
  });

  it('places within the question’s own section', () => {
    const added = { ...NEW, section: 'team' };
    const placed = applyPlacing(QUESTIONS, added, placeAt(QUESTIONS, added, 1));
    const team = layoutOf(buildOutline(placed)).sections.team;
    expect(team).toEqual(['new', 'lead']);
  });

  it('puts a place past the end last, and one before the start first', () => {
    const total = QUESTIONS.find((q) => q.uuid === 'total');
    const last = applyPlacing(QUESTIONS, total, placeAt(QUESTIONS, total, 99));
    expect(layoutOf(buildOutline(last)).root.at(-1)).toBe('total');
    const first = applyPlacing(QUESTIONS, total, placeAt(QUESTIONS, total, 0));
    expect(layoutOf(buildOutline(first)).root[0]).toBe('total');
  });

  it('numbers a group’s columns anew, changing only those that move', () => {
    const columns = [
      question('group', 'repeating_group', 1),
      question('x', 'text_input', 1, { parent: 'group' }),
      question('y', 'text_input', 2, { parent: 'group' }),
      question('z', 'text_input', 3, { parent: 'group' }),
    ];
    const z = columns[3];
    expect(placeAt(columns, z, 1)).toEqual({
      kind: 'columns',
      orders: [
        { uuid: 'z', order: 1 },
        { uuid: 'x', order: 2 },
        { uuid: 'y', order: 3 },
      ],
    });
    // Where it already is: nothing to change.
    expect(placeAt(columns, z, 3)).toEqual({ kind: 'columns', orders: [] });
  });
});
