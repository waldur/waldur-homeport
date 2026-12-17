import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';

import { getVisibleQuestions } from 'waldur-projects';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { checklistInitialValues } from '@/proposals/proposal/StepChecklistSection';

import { ComplianceAnswers } from '../ComplianceAnswers';
import { complianceFieldName } from '../complianceUtils';

import {
  fetchRequestChecklist,
  fetchRequestCompleted,
  requestChecklistKey,
  requestCompletionKey,
} from './requestAnswers';

/**
 * The answers a request gave to the questions its call offering asks, as
 * the applicant answered them: the questions their answers hide are left
 * out. Read by whoever reads the request -- the applicant, the call team, a
 * reviewer, a provider assessing its own offering.
 */
export const RequestAnswers: FC<{
  proposalUuid: string;
  requestUuid: string;
}> = ({ proposalUuid, requestUuid }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: requestChecklistKey(proposalUuid, requestUuid),
    queryFn: () => fetchRequestChecklist(proposalUuid, requestUuid),
    refetchOnWindowFocus: false,
  });
  const questions = useMemo(() => {
    const all = data?.questions ?? [];
    return getVisibleQuestions(
      all,
      complianceFieldName,
      checklistInitialValues(all),
    );
  }, [data]);

  if (isLoading) return <LoadingSpinner />;
  // Not the viewer's to read, or no questions any more: nothing to show.
  if (error || !data) return null;
  return (
    <div data-testid="request-answers">
      <h6 className="mb-2.5">{translate('Request details')}</h6>
      <ComplianceAnswers questions={questions} />
    </div>
  );
};

/**
 * "Questions to answer" under a request that leaves a required question of
 * its offering unanswered: the proposal cannot be submitted until it is.
 * Shown where the applicant can still answer, as the missing options are.
 */
export const UnansweredQuestionsHint: FC<{
  proposalUuid: string;
  requestUuid: string;
}> = ({ proposalUuid, requestUuid }) => {
  const { data: completed } = useQuery({
    queryKey: requestCompletionKey(proposalUuid, requestUuid),
    queryFn: () => fetchRequestCompleted(proposalUuid, requestUuid),
    refetchOnWindowFocus: false,
  });
  return completed === false ? (
    <span
      className="block text-xs text-danger"
      data-testid="unanswered-request-questions"
    >
      {translate('Questions to answer: edit the request')}
    </span>
  ) : null;
};
