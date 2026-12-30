import {
  DependencyCheck,
  getDependencyCheck,
  getVisibleQuestions,
} from 'waldur-projects';

import { complianceFieldName } from '../stepForm/answers';

interface AnsweredQuestion {
  uuid: string;
  description?: string | null;
  dependencies_info?: unknown;
  section?: string | null;
  existing_answer?: { answer_data?: unknown } | null;
}

/**
 * A form as its saved answers show it: the questions a condition hides left
 * out, with the answers they kept, and the check of the same rules for a
 * repeating group's questions, which only its answer's display can apply.
 */
export const getAnsweredForm = <Q extends AnsweredQuestion>(
  questions: Q[],
): { questions: Q[]; meetsDependencies: DependencyCheck } => {
  const values = Object.fromEntries(
    questions.map((question) => [
      complianceFieldName(question),
      question.existing_answer?.answer_data ?? null,
    ]),
  );
  return {
    questions: getVisibleQuestions(questions, complianceFieldName, values),
    meetsDependencies: getDependencyCheck(
      questions,
      complianceFieldName,
      values,
    ),
  };
};
