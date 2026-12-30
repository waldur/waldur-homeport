import { isEqual } from 'es-toolkit';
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
  isRequiredNow,
  isSumQuestion,
  RepeatingGroupQuestion,
} from 'waldur-projects';

/**
 * The answers of a checklist form as the portal and the micro-apps hold
 * them: each question's answer in a field named `compliance_<uuid>`, what
 * counts as answered, what stands in the way of submitting, and the answers
 * as `submit_answers` takes them.
 */

/** An object or array with nothing in it; null and undefined too. */
const isEmpty = (obj: unknown) => !obj || Object.keys(obj).length === 0;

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
    : isComplianceAnswerFilled(value) &&
      // Spaces alone are no answer, as the server trims them.
      !(typeof value === 'string' && !value.trim()) &&
      isAnswerCountMet(question, value);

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
      // A sum is worked out on the server from its inputs, never given.
      if (
        isRequiredNow(question, meetsDependencies) &&
        !isSumQuestion(question) &&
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
 * ``values`` with each question left unanswered there filled in with what the
 * server offers whoever fills in the form: the answer an earlier step gave, or
 * the user's own profile value its autofill source names. The user may change
 * it; like any answer, it is saved only with the form.
 */
export const withAutofillValues = (
  questions: ReadonlyArray<{
    uuid: string;
    autofill_value?: string | null;
    prefill?: { answer_data: unknown } | null;
  }>,
  values: Record<string, unknown>,
) => {
  const filled = { ...values };
  for (const question of questions) {
    const field = `compliance_${question.uuid}`;
    const offered = question.prefill?.answer_data ?? question.autofill_value;
    if (
      isComplianceAnswerFilled(offered) &&
      (filled[field] === undefined || filled[field] === null)
    ) {
      filled[field] = offered;
    }
  }
  return filled;
};

/**
 * ``answers`` without those an earlier step filled in to a question the form
 * does not show (`shown`: the fields it does): nobody saw them. Such a
 * question is offered its answer again once it is shown.
 */
export const withoutUnseenPrefills = <T extends { question_uuid: string }>(
  answers: Array<T & { answer_data: unknown }>,
  questions: ReadonlyArray<
    AnsweredQuestion & { prefill?: { answer_data: unknown } | null }
  >,
  shown: ReadonlySet<string>,
) =>
  answers.filter(({ question_uuid, answer_data }) => {
    const question = questions.find(({ uuid }) => uuid === question_uuid);
    return !(
      question?.prefill &&
      !shown.has(complianceFieldName(question)) &&
      isStoredAnswer(question, answer_data, question.prefill.answer_data)
    );
  });

/**
 * A blank answer for each question the server filled in (see
 * `withAutofillValues`) and the user cleared: it has no stored answer to
 * delete, but the server fills it in again unless told that it was left
 * blank.
 */
export const clearedFillIns = (
  questions: ReadonlyArray<{
    uuid: string;
    autofill_value?: string | null;
    prefill?: { answer_data: unknown } | null;
  }>,
  values: Record<string, unknown>,
) =>
  questions
    .filter(
      (question) =>
        (question.prefill || question.autofill_value) &&
        !isComplianceAnswerFilled(values[complianceFieldName(question)]),
    )
    .map(({ uuid }) => ({ question_uuid: uuid, answer_data: null }));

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
