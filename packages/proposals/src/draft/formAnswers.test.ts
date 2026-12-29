import { describe, expect, it } from 'vitest';

import {
  answerErrors,
  extractComplianceAnswers,
  getMissingComplianceAnswers,
  isComplianceAnswerFilled,
  isComplianceQuestionAnswered,
  isStoredAnswer,
  withAutofillValues,
} from '../stepForm/answers';

import {
  complianceErrorsByField,
  submitRefusals,
  unansweredQuestionErrors,
  hasValueSaveRefuses,
  phoneNumbersLeftOut,
  unsentChangesMessage,
  withoutRefusedPhoneNumbers,
} from './formAnswers';

describe('isComplianceAnswerFilled', () => {
  it('treats a boolean "No" (false) and 0 as answered', () => {
    // Regression: a naive Boolean(value) marked "No"/0 as unanswered, which
    // left the compliance step incomplete and Submit permanently disabled.
    expect(isComplianceAnswerFilled(false)).toBe(true);
    expect(isComplianceAnswerFilled(true)).toBe(true);
    expect(isComplianceAnswerFilled(0)).toBe(true);
    expect(isComplianceAnswerFilled('some text')).toBe(true);
  });

  it('treats null / undefined / empty string as unanswered', () => {
    expect(isComplianceAnswerFilled(null)).toBe(false);
    expect(isComplianceAnswerFilled(undefined)).toBe(false);
    expect(isComplianceAnswerFilled('')).toBe(false);
  });

  it('treats empty arrays/objects as unanswered but non-empty as answered', () => {
    expect(isComplianceAnswerFilled([])).toBe(false);
    expect(isComplianceAnswerFilled({})).toBe(false);
    expect(isComplianceAnswerFilled(['uuid'])).toBe(true);
  });
});

describe('isComplianceQuestionAnswered', () => {
  it('counts a multi-select below its minimum as unanswered', () => {
    const question = {
      question_type: 'multi_select',
      min_selections: 2,
      question_options: [{ uuid: 'a' }, { uuid: 'b' }],
    };
    expect(isComplianceQuestionAnswered(question, ['a'])).toBe(false);
    expect(isComplianceQuestionAnswered(question, ['a', 'b'])).toBe(true);
  });

  it('counts a confirmation as answered only when ticked', () => {
    const question = { question_type: 'confirmation' };
    expect(isComplianceQuestionAnswered(question, true)).toBe(true);
    expect(isComplianceQuestionAnswered(question, false)).toBe(false);
    expect(isComplianceQuestionAnswered(question, undefined)).toBe(false);
  });

  it('counts multiple files below their minimum as unanswered', () => {
    const question = { question_type: 'multiple_files', min_files_count: 2 };
    expect(
      isComplianceQuestionAnswered(question, [
        { name: 'a.pdf', stored_file_id: '1' },
      ]),
    ).toBe(false);
  });
});

describe('answerErrors', () => {
  it('keeps a server refusal until the answer is edited', () => {
    const submitErrors = {
      compliance_a: ['Too long.'],
      compliance_b: ['Not a PDF.'],
    };

    expect(
      answerErrors(undefined, submitErrors, { compliance_b: true }),
    ).toEqual({ compliance_a: ['Too long.'] });
  });

  it("puts a field's own check before the server's refusal", () => {
    expect(
      answerErrors(
        { compliance_a: 'At most 10' },
        { compliance_a: ['Refused.'], compliance_b: ['Refused.'] },
        {},
      ),
    ).toEqual({ compliance_a: 'At most 10', compliance_b: ['Refused.'] });
  });

  it('returns the field checks alone when nothing was refused', () => {
    const errors = { compliance_a: 'At most 10' };

    expect(answerErrors(errors, undefined, undefined)).toBe(errors);
    expect(answerErrors(undefined, undefined, undefined)).toEqual({});
  });
});

describe('extractComplianceAnswers', () => {
  describe('filtering compliance fields', () => {
    it('extracts only compliance_ prefixed fields', () => {
      const formData = {
        name: 'Test Proposal',
        description: 'Description',
        compliance_q1: 'answer1',
        compliance_q2: 'answer2',
        other_field: 'other',
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toHaveLength(2);
      expect(result).toContainEqual({
        question_uuid: 'q1',
        answer_data: 'answer1',
      });
      expect(result).toContainEqual({
        question_uuid: 'q2',
        answer_data: 'answer2',
      });
    });

    it('returns empty array when no compliance fields exist', () => {
      const formData = {
        name: 'Test Proposal',
        description: 'Description',
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toEqual([]);
    });
  });

  describe('filtering empty values', () => {
    it('skips null values', () => {
      const formData = {
        compliance_q1: 'answer1',
        compliance_q2: null,
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toHaveLength(1);
      expect(result[0].question_uuid).toBe('q1');
    });

    it('skips undefined values', () => {
      const formData = {
        compliance_q1: 'answer1',
        compliance_q2: undefined,
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toHaveLength(1);
      expect(result[0].question_uuid).toBe('q1');
    });

    it('skips empty string values', () => {
      const formData = {
        compliance_q1: 'answer1',
        compliance_q2: '',
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toHaveLength(1);
      expect(result[0].question_uuid).toBe('q1');
    });

    it('keeps falsy values like 0 and false', () => {
      const formData = {
        compliance_q1: 0,
        compliance_q2: false,
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toHaveLength(2);
      expect(result).toContainEqual({
        question_uuid: 'q1',
        answer_data: 0,
      });
      expect(result).toContainEqual({
        question_uuid: 'q2',
        answer_data: false,
      });
    });
  });

  describe('single_select conversion', () => {
    it('converts single_select string answer to array', () => {
      const formData = {
        compliance_q1: 'option-uuid',
      };
      const checklistData = {
        questions: [{ uuid: 'q1', question_type: 'single_select' }],
      };

      const result = extractComplianceAnswers(formData, checklistData);

      expect(result[0].answer_data).toEqual(['option-uuid']);
    });

    it('does not convert non-single_select string answer', () => {
      const formData = {
        compliance_q1: 'text answer',
      };
      const checklistData = {
        questions: [{ uuid: 'q1', question_type: 'text_input' }],
      };

      const result = extractComplianceAnswers(formData, checklistData);

      expect(result[0].answer_data).toBe('text answer');
    });

    it('does not convert answer when question not found in checklistData', () => {
      const formData = {
        compliance_q1: 'option-uuid',
      };
      const checklistData = {
        questions: [{ uuid: 'q2', question_type: 'single_select' }],
      };

      const result = extractComplianceAnswers(formData, checklistData);

      expect(result[0].answer_data).toBe('option-uuid');
    });

    it('handles missing checklistData gracefully', () => {
      const formData = {
        compliance_q1: 'option-uuid',
      };

      const result = extractComplianceAnswers(formData, undefined);

      expect(result[0].answer_data).toBe('option-uuid');
    });

    it('handles checklistData without questions', () => {
      const formData = {
        compliance_q1: 'option-uuid',
      };
      const checklistData = { questions: undefined };

      const result = extractComplianceAnswers(
        formData,
        checklistData as { questions: undefined },
      );

      expect(result[0].answer_data).toBe('option-uuid');
    });
  });

  describe('different answer types', () => {
    it('handles boolean answers', () => {
      const formData = {
        compliance_q1: true,
        compliance_q2: false,
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toContainEqual({
        question_uuid: 'q1',
        answer_data: true,
      });
      expect(result).toContainEqual({
        question_uuid: 'q2',
        answer_data: false,
      });
    });

    it('handles number answers', () => {
      const formData = {
        compliance_q1: 42,
        compliance_q2: 0,
      };

      const result = extractComplianceAnswers(formData);

      expect(result).toContainEqual({
        question_uuid: 'q1',
        answer_data: 42,
      });
      expect(result).toContainEqual({
        question_uuid: 'q2',
        answer_data: 0,
      });
    });

    it('handles array answers (multi_select)', () => {
      const formData = {
        compliance_q1: ['opt1', 'opt2', 'opt3'],
      };

      const result = extractComplianceAnswers(formData);

      expect(result[0].answer_data).toEqual(['opt1', 'opt2', 'opt3']);
    });

    it('handles object answers (file upload)', () => {
      const fileAnswer = {
        name: 'document.pdf',
        content: 'base64encodedcontent',
      };
      const formData = {
        compliance_q1: fileAnswer,
      };

      const result = extractComplianceAnswers(formData);

      expect(result[0].answer_data).toEqual(fileAnswer);
    });
  });

  describe('complex scenarios', () => {
    it('handles mixed answer types correctly', () => {
      const formData = {
        name: 'Test',
        compliance_text: 'text answer',
        compliance_bool: true,
        compliance_select: 'opt1',
        compliance_multi: ['opt1', 'opt2'],
        compliance_empty: '',
        compliance_null: null,
        other: 'ignored',
      };
      const checklistData = {
        questions: [
          { uuid: 'text', question_type: 'text_input' },
          { uuid: 'bool', question_type: 'boolean' },
          { uuid: 'select', question_type: 'single_select' },
          { uuid: 'multi', question_type: 'multi_select' },
          { uuid: 'empty', question_type: 'text_input' },
          { uuid: 'null', question_type: 'text_input' },
        ],
      };

      const result = extractComplianceAnswers(formData, checklistData);

      expect(result).toHaveLength(4); // empty and null are filtered out
      expect(result).toContainEqual({
        question_uuid: 'text',
        answer_data: 'text answer',
      });
      expect(result).toContainEqual({
        question_uuid: 'bool',
        answer_data: true,
      });
      expect(result).toContainEqual({
        question_uuid: 'select',
        answer_data: ['opt1'], // converted to array
      });
      expect(result).toContainEqual({
        question_uuid: 'multi',
        answer_data: ['opt1', 'opt2'],
      });
    });
  });

  describe('an answer cleared in the form', () => {
    const stored = (uuid: string, question_type: string, answer: unknown) => ({
      uuid,
      question_type,
      existing_answer: { answer_data: answer },
    });

    it('removes the stored answer of each question type left blank', () => {
      const questions = [
        stored('number', 'number', 42),
        stored('select', 'single_select', ['opt1']),
        stored('multi', 'multi_select', ['opt1', 'opt2']),
        stored('date', 'date', '2026-01-31'),
        stored('file', 'file', { name: 'plan.pdf', stored_file_id: 'f1' }),
        stored('files', 'multiple_files', [
          { name: 'a.pdf', stored_file_id: 'f2' },
        ]),
        stored('group', 'repeating_group', [{ c1: 'Row' }]),
        stored('text', 'text_input', 'Old text'),
      ];
      // As the form holds each emptied field: final-form drops an emptied
      // input's value altogether, a select or file input may leave null, a
      // list input an empty list.
      const formData = {
        compliance_number: '',
        compliance_select: null,
        compliance_multi: [],
        compliance_date: undefined,
        compliance_file: null,
        compliance_files: [],
        compliance_group: [],
      };

      expect(extractComplianceAnswers(formData, { questions })).toEqual(
        questions.map(({ uuid }) => ({
          question_uuid: uuid,
          answer_data: null,
        })),
      );
    });

    it('does not send a question left blank that has no stored answer', () => {
      const questions = [
        { uuid: 'text', question_type: 'text_input', existing_answer: null },
        { uuid: 'multi', question_type: 'multi_select' },
        stored('date', 'date', null),
      ];

      expect(
        extractComplianceAnswers(
          { compliance_text: '', compliance_multi: [], compliance_date: null },
          { questions },
        ),
      ).toEqual([]);
    });

    it('removes an answer that shows a column of a repeating group', () => {
      // The backend then hides the column as the form does, instead of
      // holding the rows to it.
      const questions = [
        stored('kind', 'single_select', ['gpu']),
        {
          ...stored('group', 'repeating_group', [{ name: 'Node', gpus: 4 }]),
          children: [
            { uuid: 'name', question_type: 'text_input' },
            {
              uuid: 'gpus',
              question_type: 'number',
              dependencies_info: { depends_on_question_uuid: 'kind' },
            },
          ],
        },
      ];

      expect(
        extractComplianceAnswers(
          { compliance_kind: null, compliance_group: [{ name: 'Node' }] },
          { questions },
        ),
      ).toEqual([
        { question_uuid: 'kind', answer_data: null },
        { question_uuid: 'group', answer_data: [{ name: 'Node' }] },
      ]);
    });

    it('sends a stored answer changed, not one kept as it is', () => {
      const questions = [
        stored('a', 'text_input', 'Old'),
        stored('b', 'boolean', true),
        stored('c', 'text_input', 'Kept'),
      ];

      expect(
        extractComplianceAnswers(
          { compliance_a: 'New', compliance_b: false, compliance_c: 'Kept' },
          { questions },
        ),
      ).toEqual([
        { question_uuid: 'a', answer_data: 'New' },
        { question_uuid: 'b', answer_data: false },
      ]);
    });
  });

  describe('only what changed since the answers were stored', () => {
    const stored = (uuid: string, question_type: string, answer: unknown) => ({
      uuid,
      question_type,
      existing_answer: { answer_data: answer },
    });
    const file = (name: string, extra = {}) => ({
      name,
      size: 8,
      mime_type: 'application/pdf',
      stored_file_id: `id-${name}`,
      ...extra,
    });

    it('sends nothing for answers as they were stored', () => {
      const questions = [
        stored('text', 'text_input', 'Kept'),
        stored('number', 'number', 0),
        stored('no', 'boolean', false),
        stored('select', 'single_select', ['opt1']),
        stored('multi', 'multi_select', ['opt1', 'opt2']),
        stored('group', 'repeating_group', [{ c1: 'Row', c2: 2 }]),
        stored('file', 'file', file('plan.pdf')),
        stored('files', 'multiple_files', [file('a.pdf'), file('b.pdf')]),
        { uuid: 'blank', question_type: 'text_input', existing_answer: null },
      ];

      expect(
        extractComplianceAnswers(
          {
            compliance_text: 'Kept',
            compliance_number: 0,
            compliance_no: false,
            // The select field may hold the option alone.
            compliance_select: 'opt1',
            compliance_multi: ['opt1', 'opt2'],
            // Keys in another order, a cell left undefined.
            compliance_group: [{ c2: 2, c1: 'Row', c3: undefined }],
            compliance_file: file('plan.pdf'),
            compliance_files: [file('a.pdf'), file('b.pdf')],
            compliance_blank: '',
          },
          { questions },
        ),
      ).toEqual([]);
    });

    it('sends each answer changed, given or cleared', () => {
      const questions = [
        stored('text', 'text_input', 'Old'),
        stored('multi', 'multi_select', ['opt1', 'opt2']),
        stored('group', 'repeating_group', [{ c1: 'Row' }]),
        stored('cleared', 'text_input', 'Gone'),
        { uuid: 'new', question_type: 'number', existing_answer: null },
      ];

      expect(
        extractComplianceAnswers(
          {
            compliance_text: 'New',
            compliance_multi: ['opt1'],
            compliance_group: [{ c1: 'Row' }, { c1: 'Another' }],
            compliance_cleared: '',
            compliance_new: 3,
          },
          { questions },
        ),
      ).toEqual([
        { question_uuid: 'text', answer_data: 'New' },
        { question_uuid: 'multi', answer_data: ['opt1'] },
        {
          question_uuid: 'group',
          answer_data: [{ c1: 'Row' }, { c1: 'Another' }],
        },
        { question_uuid: 'cleared', answer_data: null },
        { question_uuid: 'new', answer_data: 3 },
      ]);
    });

    it('reads a stored file as unchanged by the file it names alone', () => {
      // Read back with details the form's entry lacks, or the other way round.
      const questions = [
        stored('file', 'file', file('plan.pdf', { url: '/media/plan.pdf' })),
        stored('files', 'multiple_files', [
          { name: 'a.pdf', stored_file_id: 'id-a.pdf' },
        ]),
      ];

      expect(
        extractComplianceAnswers(
          {
            compliance_file: file('plan.pdf'),
            compliance_files: [file('a.pdf')],
          },
          { questions },
        ),
      ).toEqual([]);
    });

    it('sends a file answer with a new file, each entry naming its file alone', () => {
      const questions = [
        stored('files', 'multiple_files', [
          file('a.pdf', { url: '/media/a.pdf' }),
        ]),
        stored('file', 'file', file('old.pdf')),
      ];

      expect(
        extractComplianceAnswers(
          {
            compliance_files: [
              file('a.pdf', { url: '/media/a.pdf' }),
              file('b.pdf'),
            ],
            compliance_file: file('new.pdf'),
          },
          { questions },
        ),
      ).toEqual([
        { question_uuid: 'files', answer_data: [file('a.pdf'), file('b.pdf')] },
        { question_uuid: 'file', answer_data: file('new.pdf') },
      ]);
    });

    it('sends nothing on a second save with no edits', () => {
      const values = {
        compliance_text: 'Saved',
        compliance_file: file('a.pdf'),
      };
      const questions = [
        { uuid: 'text', question_type: 'text_input', existing_answer: null },
        { uuid: 'file', question_type: 'file', existing_answer: null },
      ];
      const sent = extractComplianceAnswers(values, { questions });
      expect(sent).toHaveLength(2);
      // As the checklist reads once the save stored them.
      const reread = questions.map((question) => ({
        ...question,
        existing_answer: {
          answer_data: sent.find((a) => a.question_uuid === question.uuid)
            ?.answer_data,
        },
      }));

      expect(extractComplianceAnswers(values, { questions: reread })).toEqual(
        [],
      );
    });
  });
});

describe('isStoredAnswer', () => {
  it('takes any blank for no answer', () => {
    expect(isStoredAnswer(undefined, '', null)).toBe(true);
    expect(isStoredAnswer(undefined, [], undefined)).toBe(true);
    expect(isStoredAnswer(undefined, 'x', null)).toBe(false);
    expect(isStoredAnswer(undefined, null, 'x')).toBe(false);
  });

  it('keeps the order of a list', () => {
    expect(
      isStoredAnswer(undefined, [{ a: 1 }, { a: 2 }], [{ a: 2 }, { a: 1 }]),
    ).toBe(false);
  });

  it('takes a stored file by its id, dashed or in hex', () => {
    const file = (stored_file_id: string) => ({
      name: 'a.pdf',
      stored_file_id,
    });
    expect(
      isStoredAnswer(
        { question_type: 'file' },
        file('0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9'),
        file('0a1b2c3d4e5f60718293a4b5c6d7e8f9'),
      ),
    ).toBe(true);
  });

  describe('a repeating group', () => {
    const group = { question_type: 'repeating_group' };
    const NAME = '0123456789abcdef0123456789abcdef';
    const DASHED_NAME = '01234567-89ab-cdef-0123-456789abcdef';
    const KIND = 'fedcba9876543210fedcba9876543210';

    it('compares the rows as the backend stores them', () => {
      expect(
        isStoredAnswer(
          group,
          // A row added and left empty, a cell cleared, a dashed key.
          [{ [DASHED_NAME]: 'LAMMPS', [KIND]: [] }, {}, { [NAME]: '' }],
          [{ [NAME]: 'LAMMPS' }],
        ),
      ).toBe(true);
    });

    it('takes rows left empty for no answer', () => {
      expect(isStoredAnswer(group, [{}, { [NAME]: '' }], null)).toBe(true);
      expect(isStoredAnswer(group, [{}], [{ [NAME]: 'LAMMPS' }])).toBe(false);
    });

    it('still sees a cell changed', () => {
      expect(
        isStoredAnswer(group, [{ [NAME]: 'GROMACS' }], [{ [NAME]: 'LAMMPS' }]),
      ).toBe(false);
    });
  });
});

describe('complianceErrorsByField', () => {
  const sent = [{ question_uuid: 'a' }, { question_uuid: 'b' }];

  it('puts each refusal on the answer it belongs to, as the API sends it', () => {
    // What submit_answers returns: the refused answers keyed by position.
    expect(
      complianceErrorsByField(
        { 1: { non_field_errors: ['Answer value is not valid'] } },
        sent,
      ),
    ).toEqual({ compliance_b: ['Answer value is not valid'] });
  });

  it('reads a list with an entry per answer as well', () => {
    expect(
      complianceErrorsByField(
        [{}, { non_field_errors: ['Answer value is not valid'] }],
        sent,
      ),
    ).toEqual({ compliance_b: ['Answer value is not valid'] });
  });

  it('names no field for a body that is not an entry per answer', () => {
    expect(
      complianceErrorsByField({ detail: 'No checklist configured' }, sent),
    ).toBeUndefined();
    expect(
      complianceErrorsByField({ 5: { x: ['out of the list'] } }, sent),
    ).toBeUndefined();
    expect(complianceErrorsByField([{}, {}], sent)).toBeUndefined();
  });
});

describe('unansweredQuestionErrors', () => {
  it('marks each question a refused submit lists as unanswered', () => {
    expect(
      unansweredQuestionErrors(
        {
          compliance_checklist: [
            'Answer the required questions: 2 unanswered.',
          ],
          unanswered_questions: [
            { uuid: 'q1', description: 'Ethics approval' },
            { uuid: 'q2', description: 'Data plan' },
          ],
        },
        'Answer this question',
      ),
    ).toEqual({
      compliance_q1: ['Answer this question'],
      compliance_q2: ['Answer this question'],
    });
  });

  it('leaves any other refusal alone', () => {
    expect(
      unansweredQuestionErrors(['The round is closed.'], 'x'),
    ).toBeUndefined();
    expect(
      unansweredQuestionErrors({ unanswered_questions: [] }, 'x'),
    ).toBeUndefined();
    expect(unansweredQuestionErrors(undefined, 'x')).toBeUndefined();
  });
});

describe('submitRefusals', () => {
  const tooLong = '“Project scope”: “plan.pdf” has 12 pages, limit 10.';

  it('gives the reasons a fully answered form was refused', () => {
    expect(submitRefusals({ compliance_checklist: [tooLong] })).toEqual([
      tooLong,
    ]);
  });

  it('leaves out the announcement of the unanswered questions', () => {
    expect(
      submitRefusals({
        compliance_checklist: ['2 questions are unanswered.', tooLong],
        unanswered_questions: [{ uuid: 'q1' }],
      }),
    ).toEqual([tooLong]);
  });

  it('gives those about the proposal itself, sent as a bare list', () => {
    expect(submitRefusals([tooLong])).toEqual([tooLong]);
  });

  it('gives none for any other refusal', () => {
    expect(submitRefusals({ detail: 'The round is closed.' })).toEqual([]);
    expect(submitRefusals([{ limits: ['Required.'] }])).toEqual([]);
    expect(submitRefusals(undefined)).toEqual([]);
  });
});

describe('hasValueSaveRefuses', () => {
  const form = (fields: Record<string, { error?: string; value: unknown }>) =>
    ({
      getRegisteredFields: () => Object.keys(fields),
      getFieldState: (name: string) => fields[name],
    }) as any;
  const group = {
    uuid: 'g',
    question_type: 'repeating_group',
    max_items: 2,
  };

  it('holds back a value its check refuses', () => {
    expect(
      hasValueSaveRefuses(
        form({ compliance_n: { error: 'Must be between 1 and 5.', value: 9 } }),
      ),
    ).toBe(true);
  });

  it('lets a draft leave a required answer out', () => {
    expect(
      hasValueSaveRefuses(
        form({ compliance_n: { error: 'Required', value: null } }),
      ),
    ).toBe(false);
  });

  it('lets a draft hold fewer rows than a group asks for, not more than it allows', () => {
    expect(
      hasValueSaveRefuses(
        form({
          compliance_g: { error: 'Add at least 3 rows.', value: [{}] },
        }),
        [group],
      ),
    ).toBe(false);
    expect(
      hasValueSaveRefuses(
        form({
          compliance_g: { error: 'Add at most 2 rows.', value: [{}, {}, {}] },
        }),
        [group],
      ),
    ).toBe(true);
  });

  it('lets a draft be saved past an invalid phone number', () => {
    const contacts = {
      uuid: 'c',
      question_type: 'repeating_group',
      children: [{ uuid: 'tel', question_type: 'phone_number' }],
    };
    expect(
      hasValueSaveRefuses(
        form({
          compliance_p: { error: 'Enter a valid phone number', value: '12' },
          'compliance_c[0].tel': { error: 'Enter a valid one', value: '12' },
        }),
        [{ uuid: 'p', question_type: 'phone_number' }, contacts],
      ),
    ).toBe(false);
  });
});

describe('withoutRefusedPhoneNumbers', () => {
  const questions = [
    { uuid: 'p', question_type: 'phone_number' },
    {
      uuid: 'c',
      question_type: 'repeating_group',
      children: [
        { uuid: 'name', question_type: 'text_input' },
        { uuid: 'tel', question_type: 'phone_number' },
      ],
    },
  ];

  it('keeps the saved number in place of one changed to an invalid one', () => {
    expect(
      withoutRefusedPhoneNumbers(
        { compliance_p: '12', other: 'x' },
        { compliance_p: '+3725551234' },
        questions,
      ),
    ).toEqual({ compliance_p: '+3725551234', other: 'x' });
  });

  it('sends a valid number and an unchanged legacy one as they are', () => {
    const values = { compliance_p: '+49301234567' };
    expect(withoutRefusedPhoneNumbers(values, {}, questions)).toBe(values);
    const legacy = { compliance_p: '040-123 4567' };
    expect(withoutRefusedPhoneNumbers(legacy, legacy, questions)).toBe(legacy);
  });

  it('keeps the row of a group, with its saved number', () => {
    const saved = [{ name: 'Jane', tel: '040-123 4567' }];
    expect(
      withoutRefusedPhoneNumbers(
        {
          compliance_c: [
            { name: 'Jane Doe', tel: '12' },
            { name: 'Lise', tel: '+49301234567' },
            { name: 'Otto', tel: 'abc' },
          ],
        },
        { compliance_c: saved },
        questions,
      ).compliance_c,
    ).toEqual([
      { name: 'Jane Doe', tel: '040-123 4567' },
      { name: 'Lise', tel: '+49301234567' },
      { name: 'Otto', tel: undefined },
    ]);
  });
});

describe('getMissingComplianceAnswers', () => {
  const question = (uuid: string, required: boolean, extra = {}) => ({
    uuid,
    description: `Question ${uuid}`,
    question_type: 'text_input',
    required,
    dependencies_info: null,
    ...extra,
  });
  // Shown only once question a is answered "yes".
  const dependent = question('c', true, {
    dependencies_info: {
      logic: 'and',
      conditions: [
        {
          question_uuid: 'a',
          question_description: 'Question a',
          operator: 'equals',
          required_value: 'yes',
        },
      ],
    },
  });
  const questions = [question('a', true), question('b', false), dependent];

  const uuids = (values) =>
    getMissingComplianceAnswers(questions, values).map((q) => q.uuid);

  it('lists the required questions left unanswered, not the optional ones', () => {
    expect(uuids({})).toEqual(['a']);
  });

  it('never lists a sum, which the server works out from its inputs', () => {
    const total = question('t', true, {
      question_type: 'number',
      sum_of: ['a'],
    });
    expect(
      getMissingComplianceAnswers([question('a', false), total], {}),
    ).toEqual([]);
  });

  it('gives each its place among the questions shown', () => {
    expect(
      getMissingComplianceAnswers(questions, { compliance_a: 'yes' }).map(
        (q) => [q.uuid, q.position],
      ),
    ).toEqual([['c', 3]]);
  });

  it('follows the form: a section keeps its questions, and no heading counts', () => {
    const layout = (uuid: string, question_type: string) =>
      question(uuid, false, { question_type });
    expect(
      getMissingComplianceAnswers(
        [
          layout('title', 'title'),
          layout('team', 'section'),
          question('loose', true),
          question('lead', true, { section: 'team' }),
        ],
        {},
      ).map((q) => [q.uuid, q.position]),
    ).toEqual([
      ['lead', 1],
      ['loose', 2],
    ]);
  });

  it('leaves out a question once it is answered, a "No" too', () => {
    expect(
      getMissingComplianceAnswers(
        [question('a', true, { question_type: 'boolean' })],
        { compliance_a: false },
      ),
    ).toEqual([]);
  });

  it('never lists a question its dependencies hide', () => {
    expect(uuids({ compliance_a: 'no' })).toEqual([]);
    expect(uuids({ compliance_a: 'yes' })).toEqual(['c']);
  });

  it('lists nothing without a checklist', () => {
    expect(getMissingComplianceAnswers(undefined, {})).toEqual([]);
  });

  const listed = (values, errors) =>
    getMissingComplianceAnswers(questions, values, errors).map((q) => [
      q.uuid,
      q.invalid,
    ]);

  it('keeps listing an answer its field refuses, marked invalid', () => {
    expect(
      listed(
        { compliance_a: '+372 1' },
        { compliance_a: 'Enter a valid phone number.' },
      ),
    ).toEqual([['a', true]]);
  });

  it('lists an optional question whose answer is refused too', () => {
    expect(
      listed(
        { compliance_a: 'no', compliance_b: '12' },
        { compliance_b: 'Must be between 1 and 5.' },
      ),
    ).toEqual([['b', true]]);
  });

  it('reads a refused row of a repeating group as an error', () => {
    expect(
      listed(
        { compliance_a: 'no', compliance_b: [{ name: 'x' }] },
        { compliance_b: [undefined, { name: 'Too long.' }] },
      ),
    ).toEqual([['b', true]]);
    expect(
      listed(
        { compliance_a: 'no', compliance_b: [{ name: 'x' }] },
        { compliance_b: [undefined] },
      ),
    ).toEqual([]);
  });

  it('lists an answer left out as missing, not invalid', () => {
    expect(listed({}, { compliance_a: 'This field is required.' })).toEqual([
      ['a', false],
    ]);
  });

  it('does not wait for a question of a group the answers hide', () => {
    const group = question('g', true, {
      question_type: 'repeating_group',
      children: [
        {
          uuid: 'hours',
          description: 'Core hours',
          question_type: 'number',
          required: true,
          dependencies_info: {
            logic: 'and',
            conditions: [
              {
                question_uuid: 'a',
                question_description: 'Question a',
                operator: 'equals',
                required_value: 'yes',
              },
            ],
          },
        },
      ],
    });
    const rows = [{}, {}];
    const missing = (values) =>
      getMissingComplianceAnswers([question('a', true), group], values).map(
        (q) => q.uuid,
      );
    expect(missing({ compliance_a: 'no', compliance_g: rows })).toEqual([]);
    expect(missing({ compliance_a: 'yes', compliance_g: rows })).toEqual(['g']);
    expect(
      missing({
        compliance_a: 'yes',
        compliance_g: [{ hours: 1 }, { hours: 2 }],
      }),
    ).toEqual([]);
  });

  it('lists rows that break a rule across rows as invalid, required or not', () => {
    const SHARE = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
    const group = (required: boolean) =>
      question('g', required, {
        question_type: 'repeating_group',
        column_totals: [{ question: SHARE, max: 100, exact: true }],
        children: [
          {
            uuid: SHARE,
            description: 'Share',
            question_type: 'number',
            required: true,
          },
        ],
      });
    const listed = (required: boolean, rows) =>
      getMissingComplianceAnswers([group(required)], {
        compliance_g: rows,
      }).map((q) => [q.uuid, q.invalid]);
    const over = [{ [SHARE]: 70 }, { [SHARE]: 70 }];
    expect(listed(true, over)).toEqual([['g', true]]);
    expect(listed(false, over)).toEqual([['g', true]]);
    // Short of an exact total is unfinished, not refused.
    expect(listed(true, [{ [SHARE]: 60 }])).toEqual([['g', false]]);
    expect(listed(false, [{ [SHARE]: 60 }])).toEqual([]);
  });
});

describe('phoneNumbersLeftOut', () => {
  const questions = [
    { uuid: 'p', question_type: 'phone_number', description: 'Contact phone' },
    {
      uuid: 'c',
      question_type: 'repeating_group',
      description: 'Additional contacts',
      children: [
        { uuid: 'name', question_type: 'text_input', description: 'Name' },
        { uuid: 'tel', question_type: 'phone_number', description: 'Phone' },
      ],
    },
  ];

  it('names each number a draft save left out', () => {
    const values = {
      compliance_p: '12',
      compliance_c: [
        { name: 'Jane', tel: '+49301234567' },
        { name: 'Otto', tel: 'abc' },
      ],
    };
    const sent = withoutRefusedPhoneNumbers(
      values,
      { compliance_p: '+3725551234' },
      questions,
    );
    expect(phoneNumbersLeftOut(values, sent, questions)).toEqual([
      'Contact phone',
      'Additional contacts, row 2: Phone',
    ]);
  });

  it('names none when every number is sent', () => {
    const values = { compliance_p: '+3725551234' };
    expect(
      phoneNumbersLeftOut(
        values,
        withoutRefusedPhoneNumbers(values, {}, questions),
        questions,
      ),
    ).toEqual([]);
  });
});

describe('unsentChangesMessage', () => {
  it('words a request that never reached the API', () => {
    expect(unsentChangesMessage(new TypeError('Failed to fetch'))).toBe(
      'The changes could not be sent. Check your connection and try again.',
    );
  });

  it('words a body too large for the server', () => {
    expect(unsentChangesMessage({ body: '<html/>', status: 413 })).toBe(
      'The changes could not be sent: they are too large for the server.',
    );
  });

  it('leaves an answer the API gave to be shown as it came', () => {
    expect(unsentChangesMessage({ status: 400, detail: 'No' })).toBeUndefined();
  });
});

describe('withAutofillValues', () => {
  const questions = [
    { uuid: 'name', autofill_value: 'Ada Lovelace' },
    { uuid: 'email', autofill_value: 'ada@example.com' },
    { uuid: 'orcid', autofill_value: null },
  ];

  it('fills in an unanswered question with the profile value', () => {
    expect(
      withAutofillValues(questions, { compliance_name: null }),
    ).toMatchObject({
      compliance_name: 'Ada Lovelace',
      compliance_email: 'ada@example.com',
    });
  });

  it('keeps an answer, even an empty one the user typed', () => {
    expect(
      withAutofillValues(questions, {
        compliance_name: 'A. Lovelace',
        compliance_email: '',
      }),
    ).toMatchObject({ compliance_name: 'A. Lovelace', compliance_email: '' });
  });

  it('leaves a question without a profile value empty', () => {
    expect(withAutofillValues(questions, {})).not.toHaveProperty(
      'compliance_orcid',
    );
  });

  it('does not change the values it is given', () => {
    const values = { compliance_name: null };
    withAutofillValues(questions, values);
    expect(values).toEqual({ compliance_name: null });
  });
});
