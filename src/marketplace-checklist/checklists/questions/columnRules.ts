import {
  toHexUuid,
  UNIQUE_COLUMN_TYPES,
} from '@/marketplace-checklist/groupColumnRules';
import { ChecklistQuestionForm } from '@/marketplace-checklist/types';

/** A question of the checklist, as the group's rules need it. */
export interface GroupChild {
  uuid: string;
  description?: string;
  question_type?: string;
  parent?: string | null;
  min_value?: string | number | null;
}

const sameUuid = (a: unknown, b: unknown) =>
  Boolean(toHexUuid(a)) && toHexUuid(a) === toHexUuid(b);

/** The questions of the repeating group `groupUuid`. */
export const getGroupChildren = <T extends GroupChild>(
  questions: T[] | undefined,
  groupUuid: string | undefined,
): T[] =>
  groupUuid
    ? (questions || []).filter((question) =>
        sameUuid(question.parent, groupUuid),
      )
    : [];

/** Whether a column total may sum the question: a number whose answers are
 * at least 0, so a row cannot take back what another adds. */
export const canTotalColumn = (child: GroupChild) =>
  child.question_type === 'number' &&
  child.min_value !== null &&
  child.min_value !== undefined &&
  child.min_value !== '' &&
  Number(child.min_value) >= 0;

export const canBeUniqueColumn = (child: GroupChild) =>
  UNIQUE_COLUMN_TYPES.includes(child.question_type);

const isBlank = (value: unknown) =>
  value === null || value === undefined || value === '';

/**
 * The group's rules as the API takes them, UUIDs in hex. A rule on a
 * question that is no longer a number question (a total) or a comparable
 * question (a unique column) of the group is left out, as the backend leaves
 * it out when it checks answers, but would refuse it here. Without the
 * group's questions (`children` not loaded), the rules are sent as they are.
 */
export const toColumnRulesBody = (
  formData: Pick<ChecklistQuestionForm, 'column_totals' | 'unique_columns'>,
  children?: GroupChild[],
) => {
  const childOf = (reference: unknown) =>
    children?.find((child) => sameUuid(child.uuid, reference));
  const column_totals = (formData.column_totals || [])
    .filter((rule) => rule && !isBlank(rule.question) && !isBlank(rule.max))
    .filter(
      (rule) => !children || childOf(rule.question)?.question_type === 'number',
    )
    .map((rule) => ({
      question: toHexUuid(rule.question) ?? rule.question,
      max: Number(rule.max),
      exact: Boolean(rule.exact),
    }));
  const unique_columns = [
    ...new Set(
      (formData.unique_columns || [])
        .filter((reference) => {
          if (!children) return true;
          const child = childOf(reference);
          return Boolean(child) && canBeUniqueColumn(child);
        })
        .map((reference) => toHexUuid(reference) ?? reference),
    ),
  ];
  return { column_totals, unique_columns };
};
