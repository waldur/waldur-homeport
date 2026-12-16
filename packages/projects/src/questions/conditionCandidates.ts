import { translate } from 'waldur-i18n-runtime';

import { toHexUuid } from './groupColumnRules';
import { isDisplayOnlyQuestionType } from './questionTypes';

interface CandidateQuestion {
  uuid: string;
  description?: string;
  question_type?: string;
  parent?: string | null;
  section?: string | null;
}

const sameUuid = (a: unknown, b: unknown) =>
  Boolean(toHexUuid(a)) && toHexUuid(a) === toHexUuid(b);

/**
 * The questions of a checklist that a condition of `question` may name, as
 * the server allows them.
 *
 * Only a question with an answer of its own can be named: not a title,
 * instructions or section, and not the question itself. A question inside a
 * repeating group is answered row by row, so only another question of the
 * same group can depend on it, and its answer shows or hides that question
 * in the same row. Those are named as questions of the same row. A question
 * of a group may also depend on a top-level question, except its own group,
 * whose answer shows or hides it in every row. A section cannot depend on a
 * question inside it.
 */
export const getConditionCandidates = <T extends CandidateQuestion>(
  questions: T[],
  question: { uuid?: string; parent?: string | null } | undefined,
): T[] => {
  const group = question?.parent || null;
  const answerable = questions.filter(
    (q) =>
      q.uuid !== question?.uuid &&
      !isDisplayOnlyQuestionType(q.question_type) &&
      !(question?.uuid && q.section === question.uuid),
  );
  const topLevel = answerable.filter(
    (q) => !q.parent && !(group && sameUuid(q.uuid, group)),
  );
  if (!group) return topLevel;
  const sameRow = answerable
    .filter((q) => sameUuid(q.parent, group))
    .map((q) => ({
      ...q,
      description: translate('{question} (same row)', {
        question: q.description,
      }),
    }));
  return [...topLevel, ...sameRow];
};
