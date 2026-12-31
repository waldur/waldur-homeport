import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import { isDisplayOnlyQuestionType } from 'waldur-projects';
import {
  ComplianceAnswers,
  getAnsweredForm,
  getFieldLabel,
  useCallFieldLabels,
} from 'waldur-proposals';
import { EmptyState } from 'waldur-ui';

import { useProposalChecklist } from './queries';

/**
 * The proposal's description and the applicant's answers to the call's
 * application form, under the form's headings, as the portal's proposal
 * page shows them (ComplianceAnswers).
 */
export const ApplicationTab = ({ proposal }: { proposal: Proposal }) => {
  const checklist = useProposalChecklist(proposal.uuid);
  const labels = useCallFieldLabels(proposal.call_uuid);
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
        <section aria-label={getFieldLabel('description', labels)}>
          <h5 className="mb-2">{getFieldLabel('description', labels)}</h5>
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
          <ComplianceAnswers
            questions={questions}
            meetsDependencies={meetsDependencies}
          />
        )}
      </QueryState>
    </div>
  );
};
