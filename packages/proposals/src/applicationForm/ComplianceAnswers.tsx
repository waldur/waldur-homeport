import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ChecklistAnswerList,
  DependencyCheck,
  isDisplayOnlyQuestionType,
  ParsedAnswer,
} from 'waldur-projects';
import { EmptyState } from 'waldur-ui';

/** A proposal's answers to the application form, under the form's headings.
 * `nested`: drawn inside a box that has a heading of its own.
 * `meetsDependencies`: the form's conditions (see getAnsweredForm), which
 * leave out the questions they hide in a repeating group's rows. */
export const ComplianceAnswers: FC<{
  questions?: any[] | null;
  nested?: boolean;
  meetsDependencies?: DependencyCheck;
}> = ({ questions, nested, meetsDependencies }) =>
  // Titles, instructions and sections alone take no answer to show.
  questions?.some((q) => !isDisplayOnlyQuestionType(q.question_type)) ? (
    <ChecklistAnswerList
      questions={questions}
      nested={nested}
      renderAnswer={(question) => (
        <ParsedAnswer
          question={question}
          answer={question.existing_answer}
          meetsDependencies={meetsDependencies}
        />
      )}
    />
  ) : (
    <EmptyState size="sm" message={translate('No questions to show.')} />
  );
