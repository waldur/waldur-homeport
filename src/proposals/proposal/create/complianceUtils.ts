import { isEqual } from 'es-toolkit';
import { FormApi } from 'final-form';

import { isE164PhoneNumber } from 'waldur-form';
import {
  arrangeBySection,
  breaksGroupRules,
  DependencyCheck,
  fileIdKey,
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

/** An answer as submit_answers takes it: a single select's as a list. */
const asSent = (
  question: { question_type?: string } | undefined,
  value: unknown,
): unknown =>
  typeof value === 'string' && question?.question_type === 'single_select'
    ? [value]
    : value;

/** The stored file an answer's entry names, if it names one. */
const storedFileIdOf = (entry: unknown): string | undefined => {
  const id = (entry as { stored_file_id?: unknown })?.stored_file_id;
  return typeof entry === 'object' && entry !== null && typeof id === 'string'
    ? id
    : undefined;
};

/**
 * An answer as two answers are compared by: a stored file by the file it
 * names (an entry read back may carry more, or fewer, of its details), an
 * object without the keys it leaves undefined. Key order never counts; the
 * order of a list does (a group's rows, a set of files).
 */
const comparableAnswer = (value: unknown): unknown => {
  const fileId = storedFileIdOf(value);
  if (fileId) return { stored_file_id: fileIdKey(fileId) };
  if (Array.isArray(value)) return value.map(comparableAnswer);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, comparableAnswer(item)]),
    );
  }
  return value;
};

/** `value` as a UUID in hex, or undefined when it is not one. */
const hexUuid = (value: string): string | undefined => {
  const hex = value.replace(/-/g, '').toLowerCase();
  return /^[0-9a-f]{32}$/.test(hex) ? hex : undefined;
};

const isBlankCell = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * A repeating group's rows as the backend stores them: each row keyed by its
 * questions' UUIDs in hex, without the cells left empty, and without the
 * rows that leaves empty; no rows left is no answer.
 */
const groupRowsAsStored = (value: unknown): unknown => {
  if (!Array.isArray(value)) return value;
  const rows = value
    .map((row) =>
      row && typeof row === 'object' && !Array.isArray(row)
        ? Object.fromEntries(
            Object.entries(row)
              .filter(([, cell]) => !isBlankCell(cell))
              .map(([key, cell]) => [hexUuid(key) ?? key, cell]),
          )
        : row,
    )
    .filter(
      (row) => !(row && typeof row === 'object' && !Object.keys(row).length),
    );
  return rows.length ? rows : null;
};

/**
 * Whether the form's answer to a question is the one stored: both left
 * blank, however each is held, or equal by value once both are as
 * submit_answers takes them (see comparableAnswer). A repeating group's
 * rows are compared as the backend stores them, so an empty row or cell
 * changes nothing.
 */
export const isStoredAnswer = (
  question: { question_type?: string } | undefined,
  value: unknown,
  stored: unknown,
): boolean => {
  if (question?.question_type === 'repeating_group') {
    value = groupRowsAsStored(value);
    stored = groupRowsAsStored(stored);
  }
  const given = isComplianceAnswerFilled(value);
  if (!given || !isComplianceAnswerFilled(stored)) {
    return !given && !isComplianceAnswerFilled(stored);
  }
  return isEqual(
    comparableAnswer(asSent(question, value)),
    comparableAnswer(asSent(question, stored)),
  );
};

/** A file answer's stored entries with only what names each file: the
 * details an entry read back may carry besides are not the answer's. */
const withNamingKeysOnly = (value: unknown): unknown => {
  const only = (entry: unknown) => {
    if (!storedFileIdOf(entry)) return entry;
    const { name, size, mime_type, stored_file_id } = entry as Record<
      string,
      unknown
    >;
    return { name, size, mime_type, stored_file_id };
  };
  return Array.isArray(value) ? value.map(only) : only(value);
};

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

/**
 * The compliance answers of the form's values that changed since they were
 * stored (`existing_answer` of each question, as the checklist was last
 * read), as submit_answers takes them: an answer given or changed, and
 * `null` for a question whose stored answer the form now leaves blank, which
 * deletes it. Without that the stored answer would stay, and come back on
 * the next read. An answer as stored is not sent again, nor a question left
 * blank that has no stored answer. A single select's answer is sent as a
 * list, and a file answer names each stored file by its name, size, MIME
 * type and id alone.
 */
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
    if (
      isStoredAnswer(
        question,
        answerData,
        question?.existing_answer?.answer_data,
      )
    ) {
      return [];
    }
    return [
      {
        question_uuid: questionUuid,
        answer_data: isComplianceAnswerFilled(answerData)
          ? isQuestionFileType(question?.question_type)
            ? withNamingKeysOnly(answerData)
            : asSent(question, answerData)
          : null,
      },
    ];
  });
};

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
