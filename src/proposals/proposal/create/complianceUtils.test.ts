import { describe, expect, it } from 'vitest';

import {
  complianceErrorsByField,
  extractComplianceAnswers,
  hasValueSaveRefuses,
  isComplianceAnswerFilled,
} from './complianceUtils';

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
});
