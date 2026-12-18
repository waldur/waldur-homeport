import { QuestionWithAnswer } from 'waldur-js-client';
import {
  DependencyCheck,
  getDependencyCheck,
  getRowShownChildren,
  getShownChildren,
  getVisibleQuestions,
  RepeatingGroupQuestion,
} from 'waldur-projects';
import { answerFiles, FileAttachment } from 'waldur-proposals';

/** How the portal names a form's answer to a question, which the rules read. */
const fieldName = (question: { uuid: string }) => `compliance_${question.uuid}`;

/** The answers as the form's values, which the questions' conditions read. */
const formValues = (questions: QuestionWithAnswer[]) =>
  Object.fromEntries(
    questions.map((question) => [
      fieldName(question),
      question.existing_answer?.answer_data ?? null,
    ]),
  );

/**
 * The application form as the answers show it: the questions a condition
 * hides left out, with the kept answers they hold, and the check of the same
 * rules for a repeating group's questions.
 */
export const readForm = (
  questions: QuestionWithAnswer[],
): { questions: QuestionWithAnswer[]; meetsDependencies: DependencyCheck } => {
  const values = formValues(questions);
  return {
    questions: getVisibleQuestions(questions, fieldName, values),
    meetsDependencies: getDependencyCheck(questions, fieldName, values),
  };
};

/** A file the form's answers hold, with the question it answers. */
export interface FormFile {
  file: FileAttachment;
  /** The question it answers: "Work plan", or "CVs › Row 2 › CV". */
  source: string;
}

/**
 * Every file the shown answers hold, a repeating group's included: only the
 * cells its rows show, as the form reads them.
 */
export const formFiles = (
  questions: QuestionWithAnswer[],
  meetsDependencies: DependencyCheck,
  rowLabel: (number: number) => string,
): FormFile[] =>
  questions.flatMap((question) => {
    const value: unknown = question.existing_answer?.answer_data;
    if (question.question_type === 'repeating_group' && Array.isArray(value)) {
      const group = question as unknown as RepeatingGroupQuestion;
      const shown = new Set(getShownChildren(group, meetsDependencies));
      return value.flatMap((row, index) =>
        getRowShownChildren(group, row, meetsDependencies)
          .filter((child) => shown.has(child))
          .flatMap((child) =>
            answerFiles((row as Record<string, unknown>)?.[child.uuid]).map(
              (file) => ({
                file,
                source: [
                  question.description,
                  rowLabel(index + 1),
                  child.description,
                ].join(' › '),
              }),
            ),
          ),
      );
    }
    return answerFiles(value).map((file) => ({
      file,
      source: question.description,
    }));
  });
