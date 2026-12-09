import { FormApi } from 'final-form';

import { isEmpty } from '@/core/utils';
import {
  isGroupAnswerComplete,
  RepeatingGroupQuestion,
} from '@/marketplace-checklist/RepeatingGroupField';

/**
 * True when a compliance answer counts as "answered".
 *
 * A boolean `false` ("No") and `0` are real answers — a naive `Boolean(value)`
 * check treated them as unanswered, which blocked submission for any proposal
 * needing a "No" answer. Only null/undefined/'' and empty objects/arrays are
 * unanswered. (typeof null === 'object', so null falls into the object branch
 * and isEmpty(null) === true → unanswered.)
 */
export const isComplianceAnswerFilled = (value: unknown): boolean =>
  typeof value === 'object'
    ? !isEmpty(value)
    : value !== undefined && value !== null && value !== '';

/**
 * True when a question's answer counts as answered for submitting: a
 * repeating group needs its rows filled in, not only one started.
 */
export const isComplianceQuestionAnswered = (
  question: { question_type?: string },
  value: unknown,
): boolean =>
  question.question_type === 'repeating_group'
    ? isGroupAnswerComplete(question as RepeatingGroupQuestion, value)
    : isComplianceAnswerFilled(value);

/**
 * True when the checklist asks anything the applicant must answer. A
 * checklist without a required question is optional: the compliance section
 * neither blocks submitting nor ever reads as complete.
 */
export const hasRequiredComplianceQuestion = (
  questions?: ReadonlyArray<{ required?: boolean }> | null,
): boolean => Boolean(questions?.some((question) => question.required));

/**
 * Extract compliance answers from form data for API submission
 */
export const extractComplianceAnswers = (
  formData: Record<string, unknown>,
  checklistData?: {
    questions?: Array<{ uuid: string; question_type: string }>;
  },
): Array<{ question_uuid: string; answer_data: unknown }> => {
  const complianceAnswers: Array<{
    question_uuid: string;
    answer_data: unknown;
  }> = [];

  Object.keys(formData).forEach((key) => {
    if (key.startsWith('compliance_')) {
      const questionUuid = key.replace('compliance_', '');
      let answerData = formData[key];

      // Skip null/undefined/empty values - only submit actual answers
      if (
        answerData === null ||
        answerData === undefined ||
        answerData === ''
      ) {
        return;
      }

      // Format single_select answers as arrays for backend
      // Backend expects single_select as ["uuid"] not "uuid"
      if (answerData && typeof answerData === 'string') {
        // Check if this is a single_select question by finding it in checklistData
        const isSelectQuestion = checklistData?.questions?.some(
          (q) => q.uuid === questionUuid && q.question_type === 'single_select',
        );

        if (isSelectQuestion) {
          answerData = [answerData]; // Convert "uuid" to ["uuid"] for backend
        }
      }

      complianceAnswers.push({
        question_uuid: questionUuid,
        answer_data: answerData,
      });
    }
  });

  return complianceAnswers;
};

/**
 * True when the proposal was submitted under a compliance checklist. A proposal
 * without one carries a null status; the checklist endpoint is the authority on
 * whether the viewer may read the answers.
 */
export const proposalHasCompliance = (
  proposal: { compliance_status?: unknown } | null | undefined,
): boolean => !!proposal && proposal.compliance_status !== null;

/** The messages of one refused answer, as DRF gives them for an item. */
const answerMessages = (item: unknown): string[] => {
  if (!item) return [];
  if (typeof item === 'string') return [item];
  if (Array.isArray(item)) return item.flatMap(answerMessages);
  if (typeof item === 'object') {
    return Object.values(item).flatMap(answerMessages);
  }
  return [];
};

/**
 * Why the backend refused compliance answers, as an error per form field
 * (`compliance_<uuid>`). The answers are sent as one list and refused as one:
 * the body holds an entry per refused answer, keyed by its position in the
 * list (`{"0": {"non_field_errors": [...]}}`; DRF's own list form, an entry
 * per answer, is read too). Undefined when the body names no answer -- no
 * checklist configured, a permission refused -- so the caller reports the
 * error as it is.
 */
export const complianceErrorsByField = (
  body: unknown,
  sent: Array<{ question_uuid: string }>,
): Record<string, string[]> | undefined => {
  if (!body || typeof body !== 'object') return undefined;
  const entries = Object.entries(body);
  const isPosition = (key: string) =>
    /^\d+$/.test(key) && Number(key) < sent.length;
  if (!entries.length || !entries.every(([key]) => isPosition(key))) {
    return undefined;
  }
  const errors: Record<string, string[]> = {};
  entries.forEach(([key, item]) => {
    const messages = answerMessages(item);
    if (messages.length) {
      errors[`compliance_${sent[Number(key)].question_uuid}`] = messages;
    }
  });
  return Object.keys(errors).length ? errors : undefined;
};

/**
 * Whether a field of the proposal form holds a value its own check refuses,
 * which the backend would refuse too: a number outside its range, a text over
 * its length. Save as draft waits until it is corrected. A field left empty
 * is not one -- a draft may leave a required answer out -- and neither is a
 * repeating group with fewer rows than it asks for, which a draft may hold;
 * one with more rows than it allows is.
 */
export const hasValueSaveRefuses = (
  form: Pick<FormApi, 'getRegisteredFields' | 'getFieldState'>,
  questions?: Array<{
    uuid: string;
    question_type: string;
    max_items?: number | null;
  }>,
): boolean => {
  const groups = new Map(
    (questions || [])
      .filter((question) => question.question_type === 'repeating_group')
      .map((question) => [`compliance_${question.uuid}`, question]),
  );
  return form.getRegisteredFields().some((name) => {
    const state = form.getFieldState(name);
    if (!state) return false;
    const group = groups.get(name);
    if (group) {
      return (
        Array.isArray(state.value) &&
        group.max_items != null &&
        state.value.length > group.max_items
      );
    }
    return Boolean(state.error) && isComplianceAnswerFilled(state.value);
  });
};
