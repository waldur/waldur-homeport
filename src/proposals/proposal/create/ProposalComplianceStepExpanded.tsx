import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { AccordionCard } from 'waldur-ui';
import { StepComponentProps } from 'waldur-wizard';

import { SHORT_STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { ChecklistQuestionList } from '@/marketplace-checklist/ChecklistLayout';
import { CHECKLIST_NO_CONFIGURED_MSG } from '@/marketplace-checklist/constants';
import {
  getDependencyCheck,
  getVisibleQuestions,
} from '@/marketplace-checklist/questionDependencies';
import { isDisplayOnlyQuestionType } from '@/marketplace-checklist/utils';
import { usesCallVocabulary } from '@/proposals/presentation';
import { useNotify } from '@/store/notify';

import { ChecklistQuestionInput } from './ChecklistQuestionInput';
import {
  complianceQuestionAnchorId,
  isComplianceAnswerRefused,
  isComplianceQuestionAnswered,
  proposalChecklistKey,
} from './complianceUtils';
import { StepHeaderContent } from './StepHeaderContent';

const complianceFieldName = (question: { uuid: string }) =>
  `compliance_${question.uuid}`;

export const ProposalComplianceStepExpanded: FC<StepComponentProps> = (
  props,
) => {
  const proposal = props.params?.proposal;
  const values = props.params?.values;
  // What refuses an answer, per field: its own check, or the server's on the
  // last save until the answer is edited (see answerErrors).
  const answerErrors: Record<string, unknown> | undefined =
    props.params?.answerErrors;
  const isCompleted = props.params?.isCompleted;
  const isRequired = props.params?.isRequired;
  const isOpen = props.params?.isOpen;
  const onToggle = props.params?.onToggle;
  const { showErrorResponse } = useNotify();

  const {
    data: checklistData,
    isLoading,
    error,
  } = useQuery({
    queryKey: proposalChecklistKey(proposal?.uuid),
    queryFn: () =>
      proposalProposalsChecklistRetrieve({
        path: { uuid: proposal.uuid },
        query: { include_all: true }, // Get all questions for dynamic visibility
      })
        .then((response) => response.data)
        .catch((err) => {
          const status = err.response?.status;
          if (
            (status === 400 &&
              err.response?.data?.detail === CHECKLIST_NO_CONFIGURED_MSG) ||
            status === 401 ||
            status === 403
          ) {
            // Not configured, or the viewer isn't permitted to see the
            // compliance answers — hide the section silently rather than
            // firing (and, via React Query's default retry, repeating) an
            // error toast.
            return null;
          }
          showErrorResponse(
            err,
            translate('Unable to load compliance checklist.'),
          );
          throw err;
        }),
    enabled: Boolean(proposal?.uuid),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });

  // Filter to visible questions; a repeating group's questions are shown
  // by the same answers, in every row at once
  const { visibleQuestions, meetsDependencies } = useMemo(() => {
    // The response is a union of array types; a common element type lets the
    // helper keep the question fields
    const questions: Array<
      NonNullable<typeof checklistData>['questions'][number]
    > = checklistData?.questions ?? [];
    return {
      visibleQuestions: getVisibleQuestions(
        questions,
        complianceFieldName,
        values || {},
      ),
      meetsDependencies: getDependencyCheck(
        questions,
        complianceFieldName,
        values || {},
      ),
    };
  }, [checklistData, values]);

  // The header counts what submitting needs: the visible required
  // questions. Counted with the optional ones, "9/10 answered" read as one
  // required answer missing when only an optional one was. A checklist with
  // no required question counts all of them. A refused answer is not
  // stored, so it is not counted as answered.
  const { answeredCount, totalCount, countsRequired } = useMemo(() => {
    if (!visibleQuestions.length || !values) {
      return { answeredCount: 0, totalCount: 0, countsRequired: false };
    }
    // Titles, instructions and sections take no answer.
    const answerable = visibleQuestions.filter(
      (question) => !isDisplayOnlyQuestionType(question.question_type),
    );
    const required = answerable.filter((question) => question.required);
    const counted = required.length ? required : answerable;
    const answered = counted.filter((question) => {
      const value = values[`compliance_${question.uuid}`];
      return (
        isComplianceQuestionAnswered(question, value, meetsDependencies) &&
        !isComplianceAnswerRefused(
          value,
          answerErrors?.[`compliance_${question.uuid}`],
        )
      );
    }).length;
    return {
      answeredCount: answered,
      totalCount: counted.length,
      countsRequired: required.length > 0,
    };
  }, [visibleQuestions, values, meetsDependencies, answerErrors]);

  if (!proposal?.uuid) {
    return (
      <AccordionCard
        id="step-compliance"
        title={translate('Compliance checklist')}
        subtitle={translate(
          'Additional questions may appear based on your answers.',
        )}
        isOpen={isOpen}
        onToggle={onToggle}
        actions={
          <StepHeaderContent
            isCompleted={isCompleted}
            isRequired={isRequired}
          />
        }
      >
        <div className="text-center text-quaternary p-3">
          {usesCallVocabulary()
            ? translate('Proposal not available.')
            : translate('Request not available.')}
        </div>
      </AccordionCard>
    );
  }

  if (isLoading) {
    return (
      <AccordionCard
        id="step-compliance"
        title={translate('Compliance checklist')}
        subtitle={translate(
          'Additional questions may appear based on your answers.',
        )}
        isOpen={isOpen}
        onToggle={onToggle}
        actions={
          <StepHeaderContent
            isCompleted={isCompleted}
            isRequired={isRequired}
          />
        }
      >
        <LoadingSpinner />
      </AccordionCard>
    );
  }

  if (error || !checklistData?.questions?.length) {
    return null; // Don't show compliance step if no questions configured
  }

  return (
    <AccordionCard
      id="step-compliance"
      title={translate('Compliance checklist')}
      subtitle={translate(
        'Additional questions may appear based on your answers.',
      )}
      isOpen={isOpen}
      onToggle={onToggle}
      actions={
        <StepHeaderContent
          isCompleted={isCompleted}
          isRequired={isRequired}
          metadata={
            totalCount === 0
              ? undefined
              : countsRequired
                ? translate('{answered}/{total} required answered', {
                    answered: answeredCount,
                    total: totalCount,
                  })
                : isRequired === false
                  ? translate('Optional · {answered}/{total} answered', {
                      answered: answeredCount,
                      total: totalCount,
                    })
                  : translate('{answered}/{total} answered', {
                      answered: answeredCount,
                      total: totalCount,
                    })
          }
        />
      }
    >
      <ChecklistQuestionList
        questions={visibleQuestions}
        renderQuestion={(question) => (
          // Where the list of missing answers takes the applicant.
          <div id={complianceQuestionAnchorId(question.uuid)}>
            <ChecklistQuestionInput
              question={question}
              name={`compliance_${question.uuid}`}
              strictPhoneNumbers
              meetsDependencies={meetsDependencies}
            />
          </div>
        )}
      />
    </AccordionCard>
  );
};
