import { describe, expect, it } from 'vitest';

import {
  evaluateCondition,
  evaluateQuestionVisibility,
  getDependencyCheck,
  getVisibleQuestions,
} from './questionDependencies';

const condition = (operator: string, required_value: unknown) => ({
  question_description: 'Parent',
  operator,
  required_value,
});

describe('evaluateCondition', () => {
  it('meets contains when the answer holds any of several values', () => {
    const several = condition('contains', ['patients', 'genomics']);
    expect(evaluateCondition(several, 'data on patients')).toBe(true);
    expect(evaluateCondition(several, ['genomics'])).toBe(true);
    expect(evaluateCondition(several, 'imaging')).toBe(false);
    expect(
      evaluateCondition(
        condition('not_contains', ['patients', 'genomics']),
        'patients',
      ),
    ).toBe(false);
  });

  it('compares multi-select answers by value for equals', () => {
    expect(evaluateCondition(condition('equals', ['a']), ['a'])).toBe(true);
    expect(evaluateCondition(condition('equals', ['a', 'b']), ['b', 'a'])).toBe(
      true,
    );
    expect(evaluateCondition(condition('equals', ['a']), ['a', 'b'])).toBe(
      false,
    );
  });

  it('compares multi-select answers by value for not_equals', () => {
    expect(evaluateCondition(condition('not_equals', ['a']), ['a'])).toBe(
      false,
    );
    expect(
      evaluateCondition(condition('not_equals', ['a', 'b']), ['b', 'a']),
    ).toBe(false);
    expect(evaluateCondition(condition('not_equals', ['a']), ['b'])).toBe(true);
  });

  it('compares single values strictly', () => {
    expect(evaluateCondition(condition('equals', true), true)).toBe(true);
    expect(evaluateCondition(condition('equals', true), false)).toBe(false);
    expect(evaluateCondition(condition('not_equals', 5), 5)).toBe(false);
    expect(evaluateCondition(condition('not_equals', 5), 6)).toBe(true);
  });

  it('compares a single-select form value with its stored array value', () => {
    expect(evaluateCondition(condition('equals', ['opt1']), 'opt1')).toBe(true);
    expect(evaluateCondition(condition('not_equals', ['opt1']), 'opt1')).toBe(
      false,
    );
  });

  it('compares object answers by content', () => {
    const file = { name: 'a.pdf', url: '/a' };
    expect(evaluateCondition(condition('equals', { ...file }), file)).toBe(
      true,
    );
    expect(
      evaluateCondition(condition('not_equals', [{ ...file }]), [file]),
    ).toBe(false);
  });

  it('treats a cleared multi-select as no answer', () => {
    expect(evaluateCondition(condition('not_equals', ['none']), [])).toBe(
      false,
    );
    expect(evaluateCondition(condition('not_in', ['none']), [])).toBe(false);
    expect(evaluateCondition(condition('not_empty', []), [])).toBe(false);
  });

  it('meets not_empty with any answer but blank text, as the backend', () => {
    for (const answer of ['text', ['a'], { name: 'a.pdf' }, false, 0]) {
      expect(evaluateCondition(condition('not_empty', []), answer)).toBe(true);
    }
    for (const answer of [undefined, null, '', '  \n', {}]) {
      expect(evaluateCondition(condition('not_empty', []), answer)).toBe(false);
    }
  });

  it('treats a missing answer as not meeting the condition', () => {
    expect(evaluateCondition(condition('not_equals', ['a']), undefined)).toBe(
      false,
    );
    expect(evaluateCondition(condition('not_in', ['a']), null)).toBe(false);
  });

  it('hides a question for not_in when the excluded option is selected', () => {
    expect(evaluateCondition(condition('not_in', ['none']), ['none'])).toBe(
      false,
    );
    expect(evaluateCondition(condition('not_in', ['none']), ['health'])).toBe(
      true,
    );
  });
});

describe('evaluateQuestionVisibility', () => {
  const answerOf = (values: Record<string, unknown>) => () => values.parent;

  it('shows a question without dependencies', () => {
    expect(evaluateQuestionVisibility(null, answerOf({}))).toBe(true);
  });

  it('hides a question whose multi-select not_equals dependency is unmet', () => {
    const depInfo = {
      logic: 'and' as const,
      conditions: [condition('not_equals', ['none'])],
    };
    expect(
      evaluateQuestionVisibility(depInfo, answerOf({ parent: ['none'] })),
    ).toBe(false);
    expect(
      evaluateQuestionVisibility(depInfo, answerOf({ parent: ['health'] })),
    ).toBe(true);
  });
});

const fieldNameOf = (question: { uuid: string }) => `field_${question.uuid}`;

describe('getVisibleQuestions', () => {
  const dependsOn = (question_uuid: string, required_value: unknown) => ({
    logic: 'and' as const,
    conditions: [
      {
        question_uuid,
        question_description: question_uuid,
        operator: 'equals',
        required_value,
      },
    ],
  });
  const questions = [
    { uuid: 'gate', description: 'Gate' },
    {
      uuid: 'middle',
      description: 'Middle',
      dependencies_info: dependsOn('gate', true),
    },
    {
      uuid: 'nested',
      description: 'Nested',
      dependencies_info: dependsOn('middle', 'yes'),
    },
  ];
  const visible = (values: Record<string, unknown>) =>
    getVisibleQuestions(questions, fieldNameOf, values).map(
      (q) => q.description,
    );

  it('shows a question whose parent is shown and answered to match', () => {
    expect(visible({ field_gate: true, field_middle: 'yes' })).toEqual([
      'Gate',
      'Middle',
      'Nested',
    ]);
  });

  it('hides a question under a hidden parent despite its kept answer', () => {
    expect(visible({ field_gate: false, field_middle: 'yes' })).toEqual([
      'Gate',
    ]);
  });
});

describe('getDependencyCheck', () => {
  // A question outside the list, as a repeating group's question is: its
  // rule names top-level questions.
  const dependsOn = (question_uuid: string, required_value: unknown) => ({
    logic: 'and' as const,
    conditions: [
      {
        question_uuid,
        question_description: question_uuid,
        operator: 'equals',
        required_value,
      },
    ],
  });
  const questions = [
    { uuid: 'gate', description: 'Gate' },
    {
      uuid: 'middle',
      description: 'Middle',
      dependencies_info: dependsOn('gate', true),
    },
  ];
  const check = (values: Record<string, unknown>) =>
    getDependencyCheck(questions, fieldNameOf, values);

  it('meets a rule on a shown question answered to match', () => {
    expect(check({ field_gate: true })(dependsOn('gate', true))).toBe(true);
    expect(check({ field_gate: false })(dependsOn('gate', true))).toBe(false);
  });

  it('fails a rule on a hidden question despite its kept answer', () => {
    const rule = dependsOn('middle', 'yes');
    expect(check({ field_gate: true, field_middle: 'yes' })(rule)).toBe(true);
    expect(check({ field_gate: false, field_middle: 'yes' })(rule)).toBe(false);
  });

  it('meets no rule at all', () => {
    expect(check({})(null)).toBe(true);
  });
});

describe('getVisibleQuestions with questions labelled alike', () => {
  const OTHER = 'other-option';
  // Two "Type" questions, each with a dependent shown for "Other".
  const specify = (parentUuid: string, withUuid = true) => ({
    logic: 'and' as const,
    conditions: [
      {
        ...(withUuid ? { question_uuid: parentUuid } : {}),
        question_description: 'Type',
        operator: 'in',
        required_value: [OTHER],
      },
    ],
  });
  const checklist = (withUuid: boolean) => [
    { uuid: 'aaaa1111', description: 'Type' },
    {
      uuid: 'bbbb2222',
      description: 'Please specify',
      dependencies_info: specify('aaaa1111', withUuid),
    },
    { uuid: 'cccc3333', description: 'Type' },
    {
      uuid: 'dddd4444',
      description: 'Please specify',
      dependencies_info: specify('cccc3333', withUuid),
    },
  ];
  const visible = (withUuid: boolean, values: Record<string, unknown>) =>
    getVisibleQuestions(checklist(withUuid), fieldNameOf, values).map(
      (q) => q.uuid,
    );

  it('shows only the dependent of the question answered', () => {
    expect(visible(true, { field_cccc3333: OTHER })).toEqual([
      'aaaa1111',
      'cccc3333',
      'dddd4444',
    ]);
    expect(visible(true, { field_aaaa1111: OTHER })).toEqual([
      'aaaa1111',
      'bbbb2222',
      'cccc3333',
    ]);
    expect(
      visible(true, { field_aaaa1111: OTHER, field_cccc3333: 'a' }),
    ).toEqual(['aaaa1111', 'bbbb2222', 'cccc3333']);
  });

  it('hides a dependent whose own parent is hidden', () => {
    const questions = [
      ...checklist(true),
      {
        uuid: 'eeee5555',
        description: 'Details',
        dependencies_info: {
          logic: 'and' as const,
          conditions: [
            {
              question_uuid: 'bbbb2222',
              question_description: 'Please specify',
              operator: 'not_empty',
              required_value: null,
            },
          ],
        },
      },
    ];
    // The first dependent kept an answer, but its "Type" is no longer Other;
    // the answered second dependent, labelled alike, does not show it.
    const shown = getVisibleQuestions(questions, fieldNameOf, {
      field_aaaa1111: 'a',
      field_bbbb2222: 'kept',
      field_cccc3333: OTHER,
      field_dddd4444: 'text',
    }).map((q) => q.uuid);
    expect(shown).toEqual(['aaaa1111', 'cccc3333', 'dddd4444']);
  });

  it('matches a UUID in its dashed form', () => {
    const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const questions = [
      { uuid: uuid.replace(/-/g, ''), description: 'Type' },
      {
        uuid: 'child',
        description: 'Please specify',
        dependencies_info: specify(uuid),
      },
    ];
    expect(
      getVisibleQuestions(questions, fieldNameOf, {
        [`field_${uuid.replace(/-/g, '')}`]: OTHER,
      }).map((q) => q.uuid),
    ).toEqual([uuid.replace(/-/g, ''), 'child']);
  });

  it('falls back to the description for a backend without question_uuid', () => {
    // As before the parent was sent by UUID: the label names the last
    // question carrying it.
    expect(visible(false, { field_cccc3333: OTHER })).toEqual([
      'aaaa1111',
      'bbbb2222',
      'cccc3333',
      'dddd4444',
    ]);
    expect(visible(false, { field_aaaa1111: OTHER })).toEqual([
      'aaaa1111',
      'cccc3333',
    ]);
  });
});

describe('getVisibleQuestions with sections', () => {
  const questions = [
    { uuid: 'gate', description: 'Gate' },
    {
      uuid: 'team',
      description: 'Team',
      dependencies_info: {
        logic: 'and' as const,
        conditions: [
          {
            question_description: 'Gate',
            operator: 'equals',
            required_value: true,
          },
        ],
      },
    },
    { uuid: 'lead', description: 'Lead', section: 'team' },
  ];
  // Each question's answer is held under its own UUID.
  const fieldOf = (question: { uuid: string }) => question.uuid;
  const visible = (values: Record<string, unknown>) =>
    getVisibleQuestions(questions, fieldOf, values).map((q) => q.description);

  it('shows the questions of a shown section', () => {
    expect(visible({ gate: true })).toEqual(['Gate', 'Team', 'Lead']);
  });

  it('hides the questions of a hidden section', () => {
    expect(visible({ gate: false, lead: 'Ada' })).toEqual(['Gate']);
  });

  it('fails a repeating group rule on a question in a hidden section', () => {
    const rule = {
      logic: 'and' as const,
      conditions: [
        {
          question_uuid: 'lead',
          question_description: 'Lead',
          operator: 'not_empty',
          required_value: [],
        },
      ],
    };
    const check = (gate: boolean) =>
      getDependencyCheck(questions, fieldOf, { gate, lead: 'Ada' })(rule);
    expect(check(true)).toBe(true);
    expect(check(false)).toBe(false);
  });

  it('hides a loop through a section whichever question comes first', () => {
    const condition = (description: string, value: unknown) => ({
      logic: 'and' as const,
      conditions: [
        {
          question_description: description,
          operator: 'equals',
          required_value: value,
        },
      ],
    });
    // The team is shown for a yes to Gate, Gate waits on Lead, and Lead is in
    // the team.
    const loop = [
      { uuid: 'lead', description: 'Lead', section: 'team' },
      {
        uuid: 'gate',
        description: 'Gate',
        dependencies_info: condition('Lead', 'Ada'),
      },
      {
        uuid: 'team',
        description: 'Team',
        dependencies_info: condition('Gate', true),
      },
    ];
    const values = { gate: true, lead: 'Ada' };
    expect(getVisibleQuestions(loop, fieldOf, values)).toEqual([]);
    expect(getVisibleQuestions([...loop].reverse(), fieldOf, values)).toEqual(
      [],
    );
  });
});

describe('conditions on an earlier form', () => {
  const met = (is_met: boolean) => ({
    question_uuid: 'elsewhere',
    question_description: '',
    operator: '',
    required_value: null,
    is_met,
  });
  const own = {
    question_uuid: 'kind',
    question_description: 'Kind',
    operator: 'equals',
    required_value: 'a',
    is_met: null,
  };
  const shown = (logic: string, conditions: object[], kind: string) =>
    getVisibleQuestions(
      [
        { uuid: 'kind', description: 'Kind' },
        {
          uuid: 'details',
          description: 'Details',
          dependencies_info: { logic, conditions },
        },
      ] as any,
      (question) => question.uuid,
      { kind },
    ).some((question) => question.uuid === 'details');

  it('go by what the server says', () => {
    expect(shown('and', [met(true)], '')).toBe(true);
    expect(shown('and', [met(false)], '')).toBe(false);
  });

  it('combine with conditions on this form', () => {
    expect(shown('and', [met(true), own], 'a')).toBe(true);
    expect(shown('and', [met(true), own], 'b')).toBe(false);
    expect(shown('and', [met(false), own], 'a')).toBe(false);
    expect(shown('or', [met(false), own], 'a')).toBe(true);
    expect(shown('or', [met(true), own], 'b')).toBe(true);
  });
});
