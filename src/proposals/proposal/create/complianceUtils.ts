import { isEqual } from 'es-toolkit';
import { FormApi } from 'final-form';

import { isE164PhoneNumber } from 'waldur-form';
import {
  arrangeBySection,
  breaksGroupRules,
  DependencyCheck,
  getDependencyCheck,
  getVisibleQuestions,
  isAnswerCountMet,
  isDisplayOnlyQuestionType,
  isGroupAnswerComplete,
  isQuestionFileType,
  RepeatingGroupQuestion,
} from 'waldur-projects';

import { isEmpty } from '@/core/utils';
import { translate } from '@/i18n';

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
 * repeating group needs its rows filled in, not only one started, each with
 * the questions the form's answers show (`meetsDependencies`); a
 * multi-select or multiple files at least their minimum count.
 */
export const isComplianceQuestionAnswered = (
  question: { question_type?: string },
  value: unknown,
  meetsDependencies?: DependencyCheck,
): boolean =>
  question.question_type === 'repeating_group'
    ? isGroupAnswerComplete(
        question as RepeatingGroupQuestion,
        value,
        meetsDependencies,
      )
    : isComplianceAnswerFilled(value) && isAnswerCountMet(question, value);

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

/** The proposal form's field holding a compliance question's answer. */
export const complianceFieldName = (question: { uuid: string }) =>
  `compliance_${question.uuid}`;

/** A compliance question as the form needs it to tell what is missing. */
interface ComplianceQuestion {
  uuid: string;
  description?: string | null;
  question_type?: string;
  required?: boolean;
  section?: string | null;
  dependencies_info?: unknown;
}

/** Whether a field's error, as final-form keeps it, holds any message: a
 * repeating group's is an array or object of its rows' errors. */
const holdsError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null
    ? Object.values(error).some(holdsError)
    : Boolean(error);

/**
 * True when an answer is given but refused (`error` is its field's, see
 * `answerErrors`). An answer left out is "missing", not "refused", whatever
 * its field says about it.
 */
export const isComplianceAnswerRefused = (
  value: unknown,
  error: unknown,
): boolean => isComplianceAnswerFilled(value) && holdsError(error);

/**
 * What refuses the form's answers, per field, as the fields show it: each
 * field's own check (`errors`), and the server's refusal on the last save or
 * submit (`submitErrors`) until the answer is edited. A refused answer is
 * still on screen but not stored, so it counts as invalid, not answered.
 */
export const answerErrors = (
  errors: Record<string, unknown> | undefined,
  submitErrors: Record<string, unknown> | undefined,
  dirtySinceLastSubmit: Record<string, boolean> | undefined,
): Record<string, unknown> => {
  const standing = Object.entries(submitErrors || {}).filter(
    ([name]) => !dirtySinceLastSubmit?.[name],
  );
  if (!standing.length) return errors || {};
  // A field's own check comes first, as under the field.
  return { ...Object.fromEntries(standing), ...errors };
};

/**
 * The compliance questions the form shows that stand in the way of
 * submitting, in the order the form shows them, each with its place among the
 * questions shown (`position`, from 1): a required question left unanswered,
 * and any question whose answer is refused (`invalid`; `errors` are the
 * refusals per field, see `answerErrors`). A question its dependencies hide
 * for the current answers is never among them: it cannot be answered, and is
 * not required.
 */
export const getMissingComplianceAnswers = <Q extends ComplianceQuestion>(
  questions: Q[] | null | undefined,
  values: Record<string, unknown>,
  errors?: Record<string, unknown>,
): Array<Q & { position: number; invalid: boolean }> => {
  const meetsDependencies = getDependencyCheck(
    questions || [],
    complianceFieldName,
    values || {},
  );
  // A section's questions stand under its heading, wherever their own order
  // puts them; titles, instructions and sections are not questions to count.
  const shown = arrangeBySection(
    getVisibleQuestions(questions || [], complianceFieldName, values || {}),
  )
    .flatMap(({ question, members }) => [question, ...members])
    .filter((question) => !isDisplayOnlyQuestionType(question.question_type));
  return shown.flatMap(
    (question, index): Array<Q & { position: number; invalid: boolean }> => {
      const name = complianceFieldName(question);
      const value = values?.[name];
      const position = index + 1;
      // Rows that break a rule across rows are refused, not unfinished,
      // whether the group is required or not.
      if (
        question.question_type === 'repeating_group' &&
        breaksGroupRules(
          question as unknown as RepeatingGroupQuestion,
          value,
          meetsDependencies,
        )
      ) {
        return [{ ...question, position, invalid: true }];
      }
      if (
        question.required &&
        !isComplianceQuestionAnswered(question, value, meetsDependencies)
      ) {
        return [{ ...question, position, invalid: false }];
      }
      if (isComplianceAnswerRefused(value, errors?.[name])) {
        return [{ ...question, position, invalid: true }];
      }
      return [];
    },
  );
};

/** The element around a compliance question on the form, to go to it. */
export const complianceQuestionAnchorId = (uuid: string) =>
  `compliance-question-${uuid}`;

/** A checklist question as extractComplianceAnswers reads it. */
interface AnsweredQuestion {
  uuid: string;
  question_type: string;
  existing_answer?: { answer_data?: unknown } | null;
}

/**
 * The compliance answers of the form's values, as submit_answers takes them:
 * each answer given, and `null` for a question whose stored answer the form
 * now leaves blank, which deletes it. Without that the stored answer would
 * stay, and come back on the next read. A question left blank that has no
 * stored answer is not sent. A single select's answer is sent as a list.
 */
/**
 * ``values`` with each question left unanswered there filled in with the
 * user's own profile value its autofill source names. The user may change
 * it; like any answer, it is saved only with the form.
 */
export const withAutofillValues = (
  questions: ReadonlyArray<{ uuid: string; autofill_value?: string | null }>,
  values: Record<string, unknown>,
) => {
  const filled = { ...values };
  for (const question of questions) {
    const field = `compliance_${question.uuid}`;
    if (
      question.autofill_value &&
      (filled[field] === undefined || filled[field] === null)
    ) {
      filled[field] = question.autofill_value;
    }
  }
  return filled;
};

export const extractComplianceAnswers = (
  formData: Record<string, unknown>,
  checklistData?: {
    questions?: AnsweredQuestion[];
  },
): Array<{ question_uuid: string; answer_data: unknown }> => {
  const questions = new Map(
    (checklistData?.questions || []).map((question) => [
      question.uuid,
      question,
    ]),
  );
  // A field emptied in the form may be missing from its values altogether.
  const fields = new Set([
    ...Object.keys(formData).filter((key) => key.startsWith('compliance_')),
    ...[...questions.values()]
      .filter((question) =>
        isComplianceAnswerFilled(question.existing_answer?.answer_data),
      )
      .map(complianceFieldName),
  ]);

  return [...fields].flatMap((key) => {
    const questionUuid = key.replace('compliance_', '');
    const question = questions.get(questionUuid);
    const answerData = formData[key];
    if (!isComplianceAnswerFilled(answerData)) {
      return isComplianceAnswerFilled(question?.existing_answer?.answer_data)
        ? [{ question_uuid: questionUuid, answer_data: null }]
        : [];
    }
    // The backend takes a single select's answer as ["uuid"], not "uuid".
    return [
      {
        question_uuid: questionUuid,
        answer_data:
          typeof answerData === 'string' &&
          question?.question_type === 'single_select'
            ? [answerData]
            : answerData,
      },
    ];
  });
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

/** A file answer's entries: one file is held as an object, several as a list. */
const fileEntries = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value ? [value] : [];

/** A file dropped on the form and not yet stored: its content is inlined. */
const isPendingUpload = (entry: unknown) =>
  typeof entry === 'object' && entry !== null && 'content' in entry;

/** A file the backend holds: the entry carries its stored file's id. */
const isStoredFile = (entry: unknown) =>
  typeof entry === 'object' &&
  entry !== null &&
  typeof (entry as { stored_file_id?: unknown }).stored_file_id === 'string';

/** The file's name, as an entry of either kind carries it. */
const entryName = (entry: unknown) => (entry as { name?: unknown })?.name;

/**
 * The file answers a save has stored, per form field, in place of the
 * pending uploads it sent (`sent`, the form's values): each file question's
 * answer as the checklist read after the save returns it, for an answer that
 * held a file not yet stored. Only an answer stored as the files sent, the
 * same names in the same order, is taken: anything else (an older answer, a
 * file the backend renamed) leaves the answer as it was sent.
 */
export const storedFileAnswers = (
  sent: Record<string, unknown>,
  questions?: ReadonlyArray<{
    uuid: string;
    question_type?: string;
    existing_answer?: { answer_data?: unknown } | null;
  }> | null,
): Record<string, unknown> => {
  const stored: Record<string, unknown> = {};
  (questions || []).forEach((question) => {
    if (!isQuestionFileType(question.question_type)) return;
    const name = `compliance_${question.uuid}`;
    const answer = question.existing_answer?.answer_data;
    const sentEntries = fileEntries(sent[name]);
    const storedEntries = fileEntries(answer);
    if (
      sentEntries.some(isPendingUpload) &&
      storedEntries.length === sentEntries.length &&
      storedEntries.every(isStoredFile) &&
      storedEntries.every(
        (entry, index) => entryName(entry) === entryName(sentEntries[index]),
      )
    ) {
      stored[name] = answer;
    }
  });
  return stored;
};

/**
 * A file answer as the form holds it once its save is stored (`stored`, from
 * storedFileAnswers, the entries of `sent` in order): the answer still as it
 * was sent becomes the stored one, and in a list each entry sent gives way to
 * its stored entry while a file added since stays pending. A single file
 * changed since stays as it is.
 */
export const withStoredFiles = (
  current: unknown,
  sent: unknown,
  stored: unknown,
): unknown => {
  if (isEqual(current, sent)) return stored;
  if (!Array.isArray(current) || !Array.isArray(sent)) return current;
  const storedEntries = fileEntries(stored);
  // The same file picked twice is sent twice and stored twice: each entry
  // takes the next sent entry equal to it that no other entry took.
  const taken = new Set<number>();
  return current.map((entry) => {
    const index = sent.findIndex(
      (sentEntry, sentIndex) =>
        !taken.has(sentIndex) && isEqual(sentEntry, entry),
    );
    if (index === -1) return entry;
    taken.add(index);
    return storedEntries[index];
  });
};
