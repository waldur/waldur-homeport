import { QuestionWithAnswer } from 'waldur-js-client';
import {
  DependencyCheck,
  getRowShownChildren,
  getShownChildren,
  RepeatingGroupQuestion,
} from 'waldur-projects';
import { answerFiles, FileAttachment } from 'waldur-proposals';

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
