import { FC } from 'react';

import { isDisplayOnlyQuestionType } from 'waldur-projects';
import { EmptyState } from 'waldur-ui';

import { translate } from '@/i18n';
import { ChecklistAnswerList } from '@/marketplace-checklist/ChecklistLayout';
import { ParsedAnswer } from '@/project/metadata/ParsedAnswer';

/** A proposal's answers to the application form, under the form's headings.
 * `nested`: drawn inside a box that has a heading of its own. */
export const ComplianceAnswers: FC<{
  questions?: any[] | null;
  nested?: boolean;
}> = ({ questions, nested }) =>
  // Titles, instructions and sections alone take no answer to show.
  questions?.some((q) => !isDisplayOnlyQuestionType(q.question_type)) ? (
    <ChecklistAnswerList
      questions={questions}
      nested={nested}
      renderAnswer={(question) => (
        <ParsedAnswer question={question} answer={question.existing_answer} />
      )}
    />
  ) : (
    <EmptyState size="sm" message={translate('No questions to show.')} />
  );
