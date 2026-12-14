import { describe, expect, it } from 'vitest';

import {
  applyPlacements,
  buildOutline,
  containerOf,
  FormQuestion,
  layoutOf,
  moveTo,
  nextOrder,
  placementsOf,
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

  it('puts a question added last, after any move numbers the form', () => {
    // Orders kept from an older form, all 0: a move numbers them 1 up.
    const unnumbered = QUESTIONS.map((item) => ({ ...item, order: 0 }));
    expect(nextOrder(unnumbered)).toBeGreaterThan(QUESTIONS.length);
    expect(nextOrder(QUESTIONS)).toBeGreaterThan(
      Math.max(...QUESTIONS.map((item) => item.order)),
    );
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
