import { FormApi } from 'final-form';

import { isE164PhoneNumber } from 'waldur-form';
import { isComplianceAnswerFilled } from 'waldur-proposals';

import { translate } from '@/i18n';

// The answers' own rules live in waldur-proposals, which the micro-apps'
// step forms share; the portal's imports of them stay as they were.
export {
  answerErrors,
  complianceFieldName,
  extractComplianceAnswers,
  getMissingComplianceAnswers,
  isComplianceAnswerFilled,
  isComplianceAnswerRefused,
  isComplianceQuestionAnswered,
  isStoredAnswer,
  withAutofillValues,
} from 'waldur-proposals';

/**
 * True when the checklist asks anything the applicant must answer. A
 * checklist without a required question is optional: the compliance section
 * neither blocks submitting nor ever reads as complete.
 */
export const hasRequiredComplianceQuestion = (
  questions?: ReadonlyArray<{ required?: boolean }> | null,
): boolean => Boolean(questions?.some((question) => question.required));

/** The proposal's checklist with every question, hidden ones included. */
export const proposalChecklistKey = (proposalUuid: string | undefined) =>
  ['ProposalChecklist', proposalUuid, 'include_all'] as const;

/** The element around a compliance question on the form, to go to it. */
export const complianceQuestionAnchorId = (uuid: string) =>
  `compliance-question-${uuid}`;

/**
 * What to tell the user when a save never reached the API (a network
 * failure, which the browser reports as "Failed to fetch") or was too large
 * for the server in front of it (413). Undefined for an answer the API gave,
 * which is reported as it came.
 */
export const unsentChangesMessage = (error: unknown): string | undefined => {
  if ((error as { status?: unknown })?.status === 413) {
    return translate(
      'The changes could not be sent: they are too large for the server.',
    );
  }
  if (error instanceof TypeError) {
    return translate(
      'The changes could not be sent. Check your connection and try again.',
    );
  }
  return undefined;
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

/** A compliance question with what the form needs of its group's cells. */
interface QuestionWithChildren {
  uuid: string;
  question_type: string;
  description?: string;
  max_items?: number | null;
  children?: Array<{
    uuid: string;
    question_type: string;
    description?: string;
  }>;
}

const isPhoneQuestion = (question: { question_type?: string }) =>
  question.question_type === 'phone_number';

/** The form field names of the phone number answers: a phone question's
 * own, and the phone cells of a repeating group's rows. */
const isPhoneAnswerField = (
  name: string,
  questions: QuestionWithChildren[] = [],
) =>
  questions.some((question) => {
    const field = `compliance_${question.uuid}`;
    if (isPhoneQuestion(question)) return name === field;
    return (question.children || []).some(
      (child) =>
        isPhoneQuestion(child) &&
        name.startsWith(`${field}[`) &&
        name.endsWith(`].${child.uuid}`),
    );
  });

/** A phone number the backend refuses: written, not in E.164 form, and not
 * one it already holds for the question (those it takes back unchanged). */
const isRefusedPhoneNumber = (value: unknown, stored: unknown[]) =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  !isE164PhoneNumber(value) &&
  !stored.includes(value);

/**
 * The proposal form's values as Save as draft sends them: a phone number
 * changed to one the backend refuses is left as it was saved (`initial`),
 * so the server keeps its previous value while the rest is saved. In a
 * repeating group the cell keeps the row's saved value, or is left empty
 * in a row that was not saved. An unchanged answer saved before numbers
 * were checked is sent as it is: the backend takes it back.
 */
export const withoutRefusedPhoneNumbers = (
  values: Record<string, any>,
  initial: Record<string, any>,
  questions?: QuestionWithChildren[],
): Record<string, any> => {
  let result = values;
  const replace = (key: string, value: unknown) => {
    if (result === values) result = { ...values };
    result[key] = value;
  };
  (questions || []).forEach((question) => {
    const key = `compliance_${question.uuid}`;
    if (isPhoneQuestion(question)) {
      if (isRefusedPhoneNumber(values[key], [initial[key]])) {
        replace(key, initial[key] ?? null);
      }
      return;
    }
    const phones = (question.children || []).filter(isPhoneQuestion);
    const rows = values[key];
    if (!phones.length || !Array.isArray(rows)) return;
    const savedRows: any[] = Array.isArray(initial[key]) ? initial[key] : [];
    let changed = false;
    const sent = rows.map((row, index) => {
      if (!row || typeof row !== 'object') return row;
      let cells = row;
      phones.forEach((child) => {
        const stored = savedRows.map((saved) => saved?.[child.uuid]);
        if (isRefusedPhoneNumber(row[child.uuid], stored)) {
          cells = { ...cells, [child.uuid]: savedRows[index]?.[child.uuid] };
          changed = true;
        }
      });
      return cells;
    });
    if (changed) replace(key, sent);
  });
  return result;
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
 * Why a refused submit could not take the proposal, in messages that read on
 * their own: a bare list about the proposal, such as a supporting document
 * over the call's page limit, or those about the application form under
 * `compliance_checklist`, such as a file over its question's limit. Of the
 * latter the first is left out where the body also lists the unanswered
 * questions: it announces them, and the form marks them itself. Empty for any
 * other refusal.
 */
export const submitRefusals = (body: unknown): string[] => {
  if (Array.isArray(body)) {
    return body.every((message) => typeof message === 'string')
      ? body.filter(Boolean)
      : [];
  }
  const { compliance_checklist: messages, unanswered_questions: unanswered } =
    (body ?? {}) as {
      compliance_checklist?: unknown;
      unanswered_questions?: unknown;
    };
  const list = (Array.isArray(messages) ? messages : [messages]).filter(
    (message): message is string => typeof message === 'string' && !!message,
  );
  return Array.isArray(unanswered) && unanswered.length ? list.slice(1) : list;
};

/**
 * The phone number answers `withoutRefusedPhoneNumbers` left out of `sent`,
 * named for the applicant: the question, or for a cell of a repeating group,
 * the group, the row and the column.
 */
export const phoneNumbersLeftOut = (
  values: Record<string, any>,
  sent: Record<string, any>,
  questions?: QuestionWithChildren[],
): string[] => {
  if (sent === values) return [];
  const names: string[] = [];
  (questions || []).forEach((question) => {
    const key = `compliance_${question.uuid}`;
    if (sent[key] === values[key]) return;
    if (isPhoneQuestion(question)) {
      names.push(question.description || translate('Phone number'));
      return;
    }
    const rows: any[] = Array.isArray(values[key]) ? values[key] : [];
    rows.forEach((row, index) => {
      (question.children || []).filter(isPhoneQuestion).forEach((child) => {
        if (row?.[child.uuid] !== sent[key]?.[index]?.[child.uuid]) {
          names.push(
            translate('{group}, row {row}: {question}', {
              group: question.description || translate('Repeating group'),
              row: index + 1,
              question: child.description || translate('Phone number'),
            }),
          );
        }
      });
    });
  });
  return names;
};

/**
 * Whether a field of the proposal form holds a value its own check refuses,
 * which the backend would refuse too: a number outside its range, a text over
 * its length. Save as draft waits until it is corrected. A field left empty
 * is not one -- a draft may leave a required answer out -- and neither is a
 * repeating group with fewer rows than it asks for, which a draft may hold;
 * one with more rows than it allows is. Nor is a phone number: a draft is
 * saved without it (see withoutRefusedPhoneNumbers), and its field says so.
 */
export const hasValueSaveRefuses = (
  form: Pick<FormApi, 'getRegisteredFields' | 'getFieldState'>,
  questions?: QuestionWithChildren[],
): boolean => {
  const groups = new Map(
    (questions || [])
      .filter((question) => question.question_type === 'repeating_group')
      .map((question) => [`compliance_${question.uuid}`, question]),
  );
  return form.getRegisteredFields().some((name) => {
    const state = form.getFieldState(name);
    if (!state) return false;
    if (isPhoneAnswerField(name, questions)) return false;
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
