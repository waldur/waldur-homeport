import { FormApi } from 'final-form';

import { isEmpty } from '@/core/utils';
import { getVisibleQuestions } from '@/marketplace-checklist/questionDependencies';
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

/** A compliance question as the form needs it to tell what is missing. */
interface ComplianceQuestion {
  uuid: string;
  description?: string | null;
  question_type?: string;
  required?: boolean;
  dependencies_info?: unknown;
}

/** Whether a field's error, as final-form keeps it, holds any message: a
 * repeating group's is an array or object of its rows' errors. */
const holdsError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null
    ? Object.values(error).some(holdsError)
    : Boolean(error);

/**
 * The compliance questions the form shows that stand in the way of
 * submitting, in the checklist's order, each with its place among the
 * questions shown (`position`, from 1): a required question left unanswered,
 * and any question whose answer its field refuses (`invalid`; `errors` are
 * the form's field errors). A question its dependencies hide for the current
 * answers is never among them: it cannot be answered, and is not required.
 */
export const getMissingComplianceAnswers = <Q extends ComplianceQuestion>(
  questions: Q[] | null | undefined,
  values: Record<string, unknown>,
  errors?: Record<string, unknown>,
): Array<Q & { position: number; invalid: boolean }> =>
  getVisibleQuestions(
    questions || [],
    (question) => `compliance_${question.uuid}`,
    values || {},
  ).flatMap(
    (question, index): Array<Q & { position: number; invalid: boolean }> => {
      const name = `compliance_${question.uuid}`;
      const value = values?.[name];
      const position = index + 1;
      if (question.required && !isComplianceQuestionAnswered(question, value)) {
        return [{ ...question, position, invalid: false }];
      }
      // An answer left out is "missing", not "invalid", whatever its field
      // says about it.
      if (isComplianceAnswerFilled(value) && holdsError(errors?.[name])) {
        return [{ ...question, position, invalid: true }];
      }
      return [];
    },
  );

/** The element around a compliance question on the form, to go to it. */
export const complianceQuestionAnchorId = (uuid: string) =>
  `compliance-question-${uuid}`;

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
 * The questions a refused submit names as unanswered, as an error on each
 * one's field. The backend lists them under `unanswered_questions` beside its
 * message, so the form marks each where it is instead of repeating them all
 * in a notice. Undefined for any other refusal.
 */
export const unansweredQuestionErrors = (
  body: unknown,
  message: string,
): Record<string, string[]> | undefined => {
  const questions = (body as { unanswered_questions?: unknown })
    ?.unanswered_questions;
  if (!Array.isArray(questions)) return undefined;
  const errors: Record<string, string[]> = {};
  questions.forEach((question) => {
    if (typeof question?.uuid === 'string') {
      errors[`compliance_${question.uuid}`] = [message];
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
