import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  CHECKLIST_NO_CONFIGURED_MSG,
  ChecklistQuestion,
} from 'waldur-projects';
import { AccordionCard, LoadingSpinner } from 'waldur-ui';
import { StepComponentProps } from 'waldur-wizard';

import { proposalChecklistKey } from '../draft/formAnswers';
import { useRequestPresentation } from '../requests/requestPresentation';

import { ComplianceFormCard } from './ComplianceCardView';
import { StepHeaderContent } from './StepHeaderContent';

const SHORT_STALE_TIME = 60 * 1000;

/** A call's application form without sections, as one step of the proposal. */
export const ComplianceFormStep: FC<StepComponentProps> = (props) => {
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
  const { callVocabulary } = useRequestPresentation();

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
            translate('Unable to load the application form.'),
          );
          throw err;
        }),
    enabled: Boolean(proposal?.uuid),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });

  if (!proposal?.uuid) {
    return (
      <AccordionCard
        id="step-compliance"
        title={translate('Application form')}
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
          {callVocabulary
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
        title={translate('Application form')}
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
    <ComplianceFormCard
      questions={checklistData.questions as ChecklistQuestion[]}
      values={values || {}}
      answerErrors={answerErrors}
      isCompleted={isCompleted}
      isRequired={isRequired}
      isOpen={isOpen}
      onToggle={onToggle}
    />
  );
};
