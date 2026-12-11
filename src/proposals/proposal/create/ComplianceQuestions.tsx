import { FC, useMemo } from 'react';

import { translate } from '@/i18n';
import { ChecklistQuestionList } from '@/marketplace-checklist/ChecklistLayout';
import { DependencyCheck } from '@/marketplace-checklist/questionDependencies';
import { isDisplayOnlyQuestionType } from '@/marketplace-checklist/utils';

import {
  ChecklistQuestion,
  ChecklistQuestionInput,
} from './ChecklistQuestionInput';
import {
  complianceFieldName,
  complianceQuestionAnchorId,
  isComplianceAnswerRefused,
  isComplianceQuestionAnswered,
} from './complianceUtils';
import { StepHeaderContent } from './StepHeaderContent';

interface ComplianceQuestionsProps {
  /** The questions shown for the current answers. */
  questions: ChecklistQuestion[];
  /** The rules a repeating group's questions are shown by. */
  meetsDependencies: DependencyCheck;
}

/** The questions of a compliance card, each a field of the proposal form. */
export const ComplianceQuestions: FC<ComplianceQuestionsProps> = ({
  questions,
  meetsDependencies,
}) => (
  <ChecklistQuestionList
    questions={questions}
    renderQuestion={(question) => (
      // Where the list of missing answers takes the applicant.
      <div id={complianceQuestionAnchorId(question.uuid)}>
        <ChecklistQuestionInput
          question={question}
          name={complianceFieldName(question)}
          strictPhoneNumbers
          meetsDependencies={meetsDependencies}
        />
      </div>
    )}
  />
);

/** How much of a compliance card is answered, at the right of its header. */
export const ComplianceHeaderContent: FC<
  ComplianceQuestionsProps & {
    values?: Record<string, unknown>;
    /** What refuses an answer, per field (see answerErrors). */
    answerErrors?: Record<string, unknown>;
    isCompleted: boolean;
    isRequired?: boolean;
  }
> = ({
  questions,
  meetsDependencies,
  values,
  answerErrors,
  isCompleted,
  isRequired,
}) => {
  // The header counts what submitting needs: the visible required
  // questions. Counted with the optional ones, "9/10 answered" read as one
  // required answer missing when only an optional one was. A checklist with
  // no required question counts all of them. A refused answer is not
  // stored, so it is not counted as answered.
  const { answered, total, countsRequired } = useMemo(() => {
    if (!questions.length || !values) {
      return { answered: 0, total: 0, countsRequired: false };
    }
    // Titles, instructions and sections take no answer.
    const answerable = questions.filter(
      (question) => !isDisplayOnlyQuestionType(question.question_type),
    );
    const required = answerable.filter((question) => question.required);
    const counted = required.length ? required : answerable;
    return {
      answered: counted.filter((question) => {
        const field = complianceFieldName(question);
        return (
          isComplianceQuestionAnswered(
            question,
            values[field],
            meetsDependencies,
          ) && !isComplianceAnswerRefused(values[field], answerErrors?.[field])
        );
      }).length,
      total: counted.length,
      countsRequired: required.length > 0,
    };
  }, [questions, values, meetsDependencies, answerErrors]);

  return (
    <StepHeaderContent
      isCompleted={isCompleted}
      isRequired={isRequired}
      metadata={
        total === 0
          ? undefined
          : countsRequired
            ? translate('{answered}/{total} required answered', {
                answered,
                total,
              })
            : isRequired === false
              ? translate('Optional · {answered}/{total} answered', {
                  answered,
                  total,
                })
              : translate('{answered}/{total} answered', { answered, total })
      }
    />
  );
};
