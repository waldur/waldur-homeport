import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { AccordionCard } from 'waldur-ui';
import { StepComponentProps } from 'waldur-wizard';

import { SHORT_STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { CHECKLIST_NO_CONFIGURED_MSG } from '@/marketplace-checklist/constants';
import {
  getDependencyCheck,
  getVisibleQuestions,
} from '@/marketplace-checklist/questionDependencies';
import { usesCallVocabulary } from '@/proposals/presentation';
import { useNotify } from '@/store/notify';

import {
  ComplianceHeaderContent,
  ComplianceQuestions,
} from './ComplianceQuestions';
import { complianceFieldName, proposalChecklistKey } from './complianceUtils';
import { StepHeaderContent } from './StepHeaderContent';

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
        <ComplianceHeaderContent
          questions={visibleQuestions}
          meetsDependencies={meetsDependencies}
          values={values}
          answerErrors={answerErrors}
          isCompleted={isCompleted}
          isRequired={isRequired}
        />
      }
    >
      <ComplianceQuestions
        questions={visibleQuestions}
        meetsDependencies={meetsDependencies}
      />
    </AccordionCard>
  );
};
