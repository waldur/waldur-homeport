import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Answer, QuestionAdmin } from 'waldur-js-client';
import { BooleanField, renderFieldOrDash } from 'waldur-table';

import { AnswerValue } from './AnswerValue';
import { DependencyCheck } from './questionDependencies';
import { RepeatingGroupAnswer } from './RepeatingGroupAnswer';

interface ParsedAnswerProps {
  question: QuestionAdmin;
  answer: Answer;
  /** Whether the checklist's answers show a question of a repeating group
   * (see RepeatingGroupAnswer); every question is shown without it. */
  meetsDependencies?: DependencyCheck;
}

/**
 * An answer to a question, read-only. Its value is read by its question's
 * type as AnswerValue reads it, the same as a cell of a repeating group's
 * rows; here a yes/no is a badge, and a missing answer reads N/A.
 */
export const ParsedAnswer: FC<ParsedAnswerProps> = ({
  question,
  answer,
  meetsDependencies,
}) => {
  const value: unknown = answer?.answer_data;

  if (question.question_type === 'repeating_group') {
    return (
      <RepeatingGroupAnswer
        question={question as any}
        rows={value}
        meetsDependencies={meetsDependencies}
      />
    );
  }
  if (typeof value === 'boolean') {
    return <BooleanField value={value} />;
  }
  if (value === null || value === undefined || value === '') {
    return <>{translate('N/A')}</>;
  }
  if (Array.isArray(value) && !value.length) {
    return renderFieldOrDash(null);
  }
  return <AnswerValue question={question} value={value} />;
};
