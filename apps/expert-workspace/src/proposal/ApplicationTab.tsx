import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import {
  ChecklistAnswerList,
  isDisplayOnlyQuestionType,
} from 'waldur-projects';
import { getAnsweredForm } from 'waldur-proposals';
import { EmptyState } from 'waldur-ui';

import { AnswerValue } from './AnswerValue';
import { useProposalChecklist } from './queries';

/**
 * The proposal's description and the applicant's answers to the call's
 * application form, under the form's headings, as the portal's proposal
 * page lays them out (waldur-projects' ChecklistAnswerList).
 */
export const ApplicationTab = ({ proposal }: { proposal: Proposal }) => {
  const checklist = useProposalChecklist(proposal.uuid);
  const { questions, meetsDependencies } = useMemo(
    () => getAnsweredForm(checklist.data?.questions ?? []),
    [checklist.data],
  );
  const hasAnswers = questions.some(
    (question) => !isDisplayOnlyQuestionType(question.question_type),
  );
  return (
    <div className="flex flex-col gap-6">
      {proposal.description ? (
        <section aria-label={translate('Description')}>
          <h5 className="mb-2">{translate('Description')}</h5>
          <p className="mb-0 whitespace-pre-line">{proposal.description}</p>
        </section>
      ) : null}
      <QueryState
        query={checklist}
        errorTitle={translate('Could not load the application form')}
        isEmpty={!hasAnswers}
        empty={
          <EmptyState
            size="sm"
            message={translate('No application form answers to show.')}
          />
        }
      >
        {() => (
          <ChecklistAnswerList
            questions={questions}
            renderAnswer={(question) => (
              <AnswerValue
                question={question}
                meetsDependencies={meetsDependencies}
              />
            )}
          />
        )}
      </QueryState>
    </div>
  );
};
