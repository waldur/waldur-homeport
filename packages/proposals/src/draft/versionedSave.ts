/**
 * What a save of a proposal's form sends so that it never silently replaces
 * what someone else saved meanwhile: each changed field with the version the
 * user started from, and what the backend answers where that one is gone.
 */
import { isEqual, pick, pickBy } from 'es-toolkit/compat';
import { getErrorBody } from 'waldur-auth-core';

import { toScienceFieldRows } from '../applicationForm/scienceFields';
import {
  complianceFieldName,
  extractComplianceAnswers,
  isComplianceAnswerFilled,
  isStoredAnswer,
} from '../stepForm/answers';

import { DETAIL_FIELDS } from './detailFields';
import { toProjectDetailsBody } from './saveDraft';

/** A field as the server held it when the user started from it. */
export interface FieldVersion {
  value: unknown;
  /** When an answer was saved; null for a question without one. Project
   * details have none: they are told apart by their value. */
  modified?: string | null;
}

export type FieldVersions = Record<string, FieldVersion>;

interface VersionedQuestion {
  uuid: string;
  question_type: string;
  existing_answer?: { answer_data?: unknown; modified?: string } | null;
  autofill_value?: string | null;
  prefill?: { answer_data: unknown } | null;
}

type Values = Record<string, unknown>;

const EMPTY_TEXTS = { name: '', description: '', project_summary: '' };

const isDetail = (field: string) => DETAIL_FIELDS.includes(field);

/** The form's fields as the server holds them now, as last read. */
export const savedVersions = (
  initialValues: Values,
  questions: VersionedQuestion[] = [],
): FieldVersions => ({
  ...Object.fromEntries(
    DETAIL_FIELDS.map((field) => [field, { value: initialValues[field] }]),
  ),
  // Not from the form's starting values, which may hold a suggestion.
  ...Object.fromEntries(
    questions.map((question) => [
      complianceFieldName(question),
      {
        value: question.existing_answer?.answer_data ?? null,
        modified: question.existing_answer?.modified ?? null,
      },
    ]),
  ),
});

const isBlank = (value: unknown) =>
  value === undefined || value === null || value === '';

const holds = (
  field: string,
  value: unknown,
  version: FieldVersion,
  questions: Map<string, VersionedQuestion>,
) =>
  isDetail(field)
    ? isEqual(value, version.value) ||
      (isBlank(value) && isBlank(version.value))
    : isStoredAnswer(questions.get(field), value, version.value);

const byField = (questions: VersionedQuestion[]) =>
  new Map(questions.map((item) => [complianceFieldName(item), item]));

/**
 * The versions the user's input started from, once the page has read the
 * proposal again (`read`): a field the user has changed keeps the version
 * they changed, so that what someone else saved since is a conflict and not
 * taken for what the user saw.
 */
export const followVersions = (
  started: FieldVersions | undefined,
  read: FieldVersions,
  values: Values,
  initialValues: Values,
  questions: VersionedQuestion[] = [],
): FieldVersions => {
  if (!started) return read;
  const asked = byField(questions);
  return Object.fromEntries(
    Object.entries(read).map(([field, version]) => {
      const before = started[field];
      const changed =
        before &&
        !isEqual(values[field], initialValues[field]) &&
        !holds(field, values[field], before, asked);
      return [field, changed ? before : version];
    }),
  );
};

export interface VersionedChanges {
  /** The fields sent. */
  fields: string[];
  /** For update_project_details; undefined where no detail changed. */
  details?: Values & { expected: Values };
  /** For submit_answers. */
  answers: {
    question_uuid: string;
    answer_data: unknown;
    expected_modified: string | null;
  }[];
}

/**
 * The fields the user changed, each with the version it started from.
 * `isHeldBack` leaves out those not to be sent now: refused, or in conflict.
 * A suggestion nobody touched is sent only with `withSuggestions`, as Submit
 * does: it is not the user's answer until then.
 */
export const collectChanges = ({
  values,
  initialValues,
  versions,
  questions = [],
  fieldStates,
  proposal,
  isHeldBack = () => false,
  withSuggestions = false,
}: {
  values: Values;
  initialValues: Values;
  versions: FieldVersions;
  questions?: VersionedQuestion[];
  fieldStates: Parameters<typeof toProjectDetailsBody>[1];
  proposal: object;
  isHeldBack?(field: string): boolean;
  withSuggestions?: boolean;
}): VersionedChanges => {
  const asked = byField(questions);
  const isTouched = (field: string) =>
    !isEqual(values[field], initialValues[field]);

  const body = toProjectDetailsBody(
    // The form drops a text emptied: sent as empty, or it would stay.
    { ...EMPTY_TEXTS, ...pickBy(values, (value) => value !== undefined) },
    fieldStates,
    proposal,
  );
  const was = toProjectDetailsBody(
    Object.fromEntries(
      DETAIL_FIELDS.map((field) => [field, versions[field]?.value]),
    ),
    fieldStates,
    proposal,
  );
  const details = DETAIL_FIELDS.filter(
    (field) =>
      field in body &&
      isTouched(field) &&
      !isHeldBack(field) &&
      !isEqual(body[field], was[field]) &&
      !(isBlank(body[field]) && isBlank(was[field])),
  );

  const clearsSuggestion = (question: VersionedQuestion, value: unknown) =>
    Boolean(question.prefill || question.autofill_value) &&
    !isComplianceAnswerFilled(value);
  const answers = [...asked].filter(
    ([field, question]) =>
      field in versions &&
      !isHeldBack(field) &&
      (isTouched(field) ||
        (withSuggestions && isComplianceAnswerFilled(values[field]))) &&
      (!holds(field, values[field], versions[field], asked) ||
        clearsSuggestion(question, values[field])),
  );
  const sent = new Map(
    extractComplianceAnswers(
      pick(
        values,
        answers.map(([field]) => field),
      ),
      {
        questions: answers.map(([field, question]) => ({
          ...question,
          existing_answer: { answer_data: versions[field].value },
        })),
      },
    ).map((answer) => [answer.question_uuid, answer.answer_data]),
  );

  return {
    fields: [...details, ...answers.map(([field]) => field)],
    details: details.length
      ? {
          ...pick(body, details),
          expected: Object.fromEntries(
            details
              // Left out of the proposal: the user saw no value to compare.
              .filter((field) => was[field] !== undefined)
              .map((field) => [
                field,
                field === 'requested_duration_months'
                  ? was[field]
                  : (was[field] ?? ''),
              ]),
          ),
        }
      : undefined,
    answers: answers.map(([field, question]) => ({
      question_uuid: question.uuid,
      answer_data: sent.get(question.uuid) ?? null,
      expected_modified: versions[field].modified ?? null,
    })),
  };
};

/** A field someone else saved since the user started from it. */
export interface FieldConflict {
  field: string;
  /** What the server holds now, as the form holds it. */
  current: FieldVersion;
  /** Who saved it, where known and shown to the user. */
  savedBy?: string;
}

/** The conflicts a refused save names; undefined for any other error. */
export const conflictsOf = (error: unknown): FieldConflict[] | undefined => {
  const conflicts = getErrorBody(error)?.conflicts;
  if (!Array.isArray(conflicts) || !conflicts.length) return undefined;
  return conflicts.map((conflict) => {
    if (conflict.question_uuid) {
      const answer = conflict.existing_answer;
      return {
        field: complianceFieldName({ uuid: conflict.question_uuid }),
        current: {
          value: answer?.answer_data ?? null,
          modified: answer?.modified ?? null,
        },
        savedBy: answer?.user_name || undefined,
      };
    }
    return {
      field: conflict.field,
      current: {
        value:
          conflict.field === 'science_fields'
            ? toScienceFieldRows(conflict.value)
            : conflict.value,
      },
      savedBy: conflict.saved_by_name || undefined,
    };
  });
};

const sameUuid = (a: string, b: string) =>
  a.replace(/-/g, '') === b.replace(/-/g, '');

/** What `submit_answers` was sent, as the versions it became. */
export const versionsOfAnswers = (
  sent: VersionedChanges['answers'],
  saved: ReadonlyArray<{ question_uuid: string; modified: string | null }>,
): FieldVersions =>
  Object.fromEntries(
    sent.map(({ question_uuid, answer_data }) => [
      complianceFieldName({ uuid: question_uuid }),
      {
        value: answer_data,
        modified:
          saved.find((answer) => sameUuid(answer.question_uuid, question_uuid))
            ?.modified ?? null,
      },
    ]),
  );

/** The proposal as read, holding `versions` of its details. */
export const withDetailVersions = <P extends object>(
  proposal: P,
  versions: FieldVersions,
): P => ({
  ...proposal,
  ...Object.fromEntries(
    Object.entries(versions)
      .filter(([field]) => isDetail(field))
      .map(([field, { value }]) => [field, value]),
  ),
});

/** The checklist as read, holding `versions` of its answers. What the server
 * suggested for one is no longer offered: it was answered, or left blank. */
export const withAnswerVersions = <
  C extends { questions?: VersionedQuestion[] },
>(
  checklist: C,
  versions: FieldVersions,
): C => ({
  ...checklist,
  questions: checklist.questions?.map((question) => {
    const version = versions[complianceFieldName(question)];
    if (!version) return question;
    return {
      ...question,
      autofill_value: null,
      prefill: null,
      existing_answer: isComplianceAnswerFilled(version.value)
        ? {
            ...question.existing_answer,
            answer_data: version.value,
            modified: version.modified ?? undefined,
          }
        : null,
    };
  }),
});

/** Whether the form holds what the server does, so nothing is in conflict. */
export const agrees = (
  { field, current }: FieldConflict,
  values: Values,
  questions: VersionedQuestion[] = [],
) => holds(field, values[field], current, byField(questions));

/**
 * The fields whose input says what the server holds, but not in its very
 * words: a text emptied, a file with more of its details. They take the saved
 * value, or the form would count them as unsaved. Not a group or a list with
 * a row still to fill in.
 */
export const savedInOtherWords = (
  values: Values,
  initialValues: Values,
  versions: FieldVersions,
  questions: VersionedQuestion[] = [],
): string[] => {
  const asked = byField(questions);
  return Object.keys(versions).filter((field) => {
    const value = values[field];
    const saved = versions[field].value;
    return (
      value !== initialValues[field] &&
      holds(field, value, versions[field], asked) &&
      holds(field, initialValues[field], versions[field], asked) &&
      (asked.get(field)?.question_type !== 'repeating_group' ||
        (Array.isArray(value) ? value.length : 0) ===
          (Array.isArray(saved) ? saved.length : 0))
    );
  });
};
