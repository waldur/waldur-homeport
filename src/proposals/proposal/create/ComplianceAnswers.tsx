import { FC } from 'react';

import { EmptyState } from 'waldur-ui';

import { translate } from '@/i18n';
import { ChecklistAnswerList } from '@/marketplace-checklist/ChecklistLayout';
import { isDisplayOnlyQuestionType } from '@/marketplace-checklist/utils';
import { ParsedAnswer } from '@/project/metadata/ParsedAnswer';

/** A proposal's compliance answers to read, under the form's headings. */
export const ComplianceAnswers: FC<{ questions?: any[] | null }> = ({
  questions,
}) =>
  // Titles, instructions and sections alone take no answer to show.
  questions?.some((q) => !isDisplayOnlyQuestionType(q.question_type)) ? (
    <ChecklistAnswerList
      questions={questions}
      renderAnswer={(question) => (
        <ParsedAnswer question={question} answer={question.existing_answer} />
      )}
    />
  ) : (
    <EmptyState size="sm" message={translate('No compliance questions.')} />
  );
