import { FC } from 'react';
import { Answer, QuestionAdmin } from 'waldur-js-client';

import { translate } from '@/i18n';
import { DependencyCheck } from '@/marketplace-checklist/questionDependencies';
import { RepeatingGroupAnswer } from '@/marketplace-checklist/RepeatingGroupField';
import { BooleanField } from '@/table/BooleanField';
import { renderFieldOrDash } from '@/table/utils';

import { AnswerValue } from './AnswerValue';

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
