import { describe, expect, it } from 'vitest';
import type { ChecklistQuestionForm } from 'waldur-projects';

import {
  buildPreviewQuestions,
  dependsOnEarlierAnswer,
  DRAFT_UUID,
  previewRoot,
  previewScope,
} from './preview';

const question = (
  uuid: string,
  question_type: string,
  order: number,
  extra: object = {},
) =>
  ({
    uuid,
    url: `/questions/${uuid}/`,
    question_type,
    description: `Question ${uuid}`,
    order,
    required: false,
    parent: null,
    section: null,
    question_options: [],
    dependency_logic_operator: 'and',
    ...extra,
  }) as any;

const condition = (
  of: string,
  on: string,
  operator = 'not_empty',
  required_answer_value?: unknown,
) =>
  ({
    uuid: `${of}-on-${on}`,
    question: `/questions/${of}/`,
    depends_on_question: `/questions/${on}/`,
    operator,
    required_answer_value,
  }) as any;

const QUESTIONS = [
  question('kind', 'single_select', 1, {
    question_options: [
      { uuid: 'kind-a', label: 'A' },
      { uuid: 'kind-b', label: 'B' },
    ],
  }),
  question('details', 'section', 2),
  question('why', 'text_area', 3, { section: 'details' }),
  question('how', 'text_input', 4, { section: 'details' }),
  question('table', 'repeating_group', 5),
  question('cell', 'text_input', 6, { parent: 'table' }),
  question('later', 'text_input', 7),
  question('other', 'boolean', 8),
];

const CONDITIONS = [
  condition('details', 'kind', 'equals', ['kind-b']),
  condition('later', 'how'),
];

describe('buildPreviewQuestions', () => {
  const built = buildPreviewQuestions(QUESTIONS, CONDITIONS);
  const find = (uuid: string) => built.find((item) => item.uuid === uuid);

  it('gives each question its conditions as the applicant form reads them', () => {
    expect(find('details').dependencies_info).toEqual({
      logic: 'and',
      conditions: [
        {
          question_uuid: 'kind',
          question_description: 'Question kind',
          operator: 'equals',
          required_value: ['kind-b'],
        },
      ],
    });
    expect(find('why').dependencies_info).toBeNull();
  });

  it('takes a condition on an earlier form as met', () => {
    const [kind, other] = buildPreviewQuestions(
      [QUESTIONS[0], QUESTIONS[7]],
      [condition('other', 'asked-before', 'equals', true)],
    );
    expect(other.dependencies_info.conditions[0]).toMatchObject({
      is_met: true,
    });
    expect(dependsOnEarlierAnswer(other)).toBe(true);
    expect(dependsOnEarlierAnswer(kind)).toBe(false);
  });

  it('puts the columns of a repeating group under it', () => {
    expect(find('cell')).toBeUndefined();
    expect(find('table').children.map((child) => child.uuid)).toEqual(['cell']);
  });

  it('shows the open question with its unsaved settings', () => {
    const [kind] = buildPreviewQuestions(QUESTIONS, CONDITIONS, {
      question: QUESTIONS[0],
      values: {
        description: 'Which kind?',
        question_type: 'single_select',
        required: true,
        order: 1,
        options: ['A', 'B', 'C'],
        dependency_logic_operator: 'and',
      },
    });
    expect(kind.description).toBe('Which kind?');
    expect(kind.required).toBe(true);
    // A kept option keeps its UUID, so conditions on it still hold.
    expect(kind.question_options).toEqual([
      { uuid: 'kind-a', label: 'A' },
      { uuid: 'kind-b', label: 'B' },
      { uuid: `${DRAFT_UUID}-option-2`, label: 'C' },
    ]);
  });

  it('shows a cleared setting as none, not as its stored value', () => {
    const stored = question('amount', 'number', 1, {
      user_guidance: 'Use whole euros',
      min_value: '10',
      max_value: '1000',
    });
    // The form drops emptied fields from its values.
    const [amount] = buildPreviewQuestions([stored], [], {
      question: stored,
      values: {
        description: 'Amount',
        question_type: 'number',
        min_value: '10',
      } as any,
    });
    expect(amount.user_guidance).toBeNull();
    expect(amount.max_value).toBeNull();
    expect(amount.min_value).toBe('10');
  });

  it('uses the unsaved conditions of the open question', () => {
    const built = buildPreviewQuestions(QUESTIONS, CONDITIONS, {
      question: QUESTIONS[7],
      values: {
        description: 'Other?',
        question_type: 'boolean',
        order: 8,
        dependency_logic_operator: 'or',
        conditions: [
          {
            depends_on_question: '/questions/kind/',
            operator: 'equals',
            required_answer_value: ['kind-a'],
          },
          // Not finished yet: left out.
          {
            depends_on_question: '/questions/how/',
            operator: undefined,
            required_answer_value: undefined,
          },
        ],
      },
    });
    expect(
      built.find((item) => item.uuid === 'other').dependencies_info,
    ).toEqual({
      logic: 'or',
      conditions: [
        expect.objectContaining({ question_uuid: 'kind', operator: 'equals' }),
      ],
    });
  });

  it('shows the open question where a move put it, or where it was edited to', () => {
    // Opened at the top; moved in the outline to the end of the form.
    const opened = QUESTIONS[0];
    const moved = QUESTIONS.map((item) =>
      item.uuid === 'kind' ? { ...item, order: 9 } : item,
    );
    const values: ChecklistQuestionForm = {
      description: 'Which kind?',
      question_type: 'single_select',
      order: 1,
      section: null,
      dependency_logic_operator: 'and',
    };
    const last = (draft: ChecklistQuestionForm) =>
      buildPreviewQuestions(moved, CONDITIONS, {
        question: opened,
        values: draft,
      }).at(-1).uuid;
    expect(last(values)).toBe('kind');
    // An order changed in the editor is the one shown.
    expect(last({ ...values, order: 0 })).toBe('other');
  });

  it('adds a question being added, where its order puts it', () => {
    const built = buildPreviewQuestions(QUESTIONS, CONDITIONS, {
      values: {
        description: 'New one',
        question_type: 'text_input',
        order: 1.5,
        section: null,
        dependency_logic_operator: 'and',
      },
    });
    expect(built.map((item) => item.uuid).slice(0, 3)).toEqual([
      'kind',
      DRAFT_UUID,
      'details',
    ]);
  });
});

describe('buildPreviewQuestions positions', () => {
  const values: ChecklistQuestionForm = {
    description: 'New one',
    question_type: 'text_input',
    section: null,
    dependency_logic_operator: 'and',
  };
  const uuids = (draft: Parameters<typeof buildPreviewQuestions>[2]) =>
    buildPreviewQuestions(QUESTIONS, CONDITIONS, draft).map(
      (item) => item.uuid,
    );

  it('puts the open question at the place its editor gives it', () => {
    const other = QUESTIONS.at(-1);
    expect(
      uuids({
        question: other,
        values: { ...values, question_type: 'boolean', order: 2 },
        position: 2,
      }).slice(0, 3),
    ).toEqual(['kind', 'other', 'details']);
  });

  it('puts a question being added at its place in its section', () => {
    const built = buildPreviewQuestions(QUESTIONS, CONDITIONS, {
      values: { ...values, section: 'details' },
      position: 2,
    });
    const inSection = built
      .filter((item) => item.section === 'details')
      .map((item) => item.uuid);
    expect(inSection).toEqual(['why', DRAFT_UUID, 'how']);
  });
});

describe('previewScope', () => {
  const built = buildPreviewQuestions(QUESTIONS, CONDITIONS);
  const scope = (uuid: string) => [...previewScope(built, uuid)].sort();

  it('shows a question with the questions and sections it shows', () => {
    expect(scope('kind')).toEqual(['details', 'how', 'kind', 'later', 'why']);
  });

  it('shows a question with what shows it, and its section', () => {
    expect(scope('later')).toEqual(['details', 'how', 'kind', 'later']);
  });

  it('shows the whole of a section', () => {
    expect(scope('details')).toEqual([
      'details',
      'how',
      'kind',
      'later',
      'why',
    ]);
  });

  it('shows the whole group of a column', () => {
    expect(scope('cell')).toEqual(['table']);
    expect(previewRoot(built, 'cell').uuid).toBe('table');
  });

  it('shows a question nothing depends on alone', () => {
    expect(scope('other')).toEqual(['other']);
  });

  it('shows the answer that makes a question or a column required', () => {
    const required = buildPreviewQuestions(
      QUESTIONS.map((item) =>
        ['later', 'cell'].includes(item.uuid)
          ? { ...item, required_when_question: 'other' }
          : item,
      ),
      CONDITIONS,
    );
    expect([...previewScope(required, 'cell')].sort()).toEqual([
      'other',
      'table',
    ]);
    expect([...previewScope(required, 'later')]).toContain('other');
  });

  it('leaves out a condition the editor switched off', () => {
    const [draft] = buildPreviewQuestions([], [], {
      values: {
        description: 'Draft',
        question_type: 'text_input',
        required_when: false,
        required_when_question: 'other',
        dependency_logic_operator: 'and',
      },
    });
    expect(draft.required_when_question).toBeNull();
  });
});
