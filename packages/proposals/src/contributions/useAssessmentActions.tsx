import { translate } from 'waldur-i18n-runtime';
import {
  proposalProposalsAddAssessment,
  proposalProposalsDeclineContribution,
  proposalProposalsPickAssessment,
  StepContribution,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';

import { ProposalRef } from '../types';
import { contributionOutcomeLabel } from '../workflow/constants';
import { proposalWorkflowStatesKey } from '../workflow/queries';

import { proposalContributionsKey } from './queries';

/**
 * What is done with several assessments of one offering: adding one of one's
 * own beside the offering's, taking it back while it is open, and picking the
 * one that stands.
 */
export const useAssessmentActions = (
  proposal: ProposalRef,
  contribution: StepContribution,
  refetch?: () => void,
) => {
  const invalidateQueries = [
    { queryKey: proposalContributionsKey(proposal.uuid) },
    { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
  ];
  const path = { uuid: proposal.uuid };
  const body = { contribution_uuid: contribution.uuid };
  const offering = contribution.offering_name || translate('the offering');
  const author = contribution.contributor_full_name;
  const add = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => proposalProposalsAddAssessment({ path, body }),
    confirmation: {
      title: translate('Add your own assessment'),
      body: translate(
        'You assess {offering} yourself, beside its team’s assessment. Your colleagues cannot fill yours in. Once several are submitted, whoever completes the step picks the one that stands.',
        { offering },
      ),
      options: { positiveButton: translate('Add assessment') },
    },
    successMessage: translate('Your assessment is ready to fill in.'),
    errorMessage: translate('Unable to add an assessment.'),
    closeModal: false,
    refetch,
    invalidateQueries,
  });
  const takeBackOwn = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => proposalProposalsDeclineContribution({ path, body }),
    confirmation: {
      title: translate('Take back your assessment'),
      body: translate(
        'Your additional assessment of {offering} is taken out of the step. You can add it again until the step’s deadline; what you wrote stays.',
        { offering },
      ),
      options: { positiveButton: translate('Take back') },
    },
    successMessage: translate('Your assessment is taken back.'),
    errorMessage: translate('Unable to take back your assessment.'),
    closeModal: false,
    refetch,
    invalidateQueries,
  });
  const pick = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => proposalProposalsPickAssessment({ path, body }),
    confirmation: {
      title: translate('Pick this assessment'),
      body: (
        <>
          <p>
            {author
              ? translate(
                  'The assessment by {author} ({outcome}) stands for {offering}.',
                  {
                    author,
                    outcome: contributionOutcomeLabel(contribution.outcome),
                    offering,
                  },
                )
              : translate(
                  'This assessment ({outcome}) stands for {offering}.',
                  {
                    outcome: contributionOutcomeLabel(contribution.outcome),
                    offering,
                  },
                )}
          </p>
          <p className="mb-0">
            {translate(
              'Its outcome, conditions and recommended amounts are the offering’s; the others stay on record. If the step waits for nothing else, it may complete at once.',
            )}
          </p>
        </>
      ),
      options: { positiveButton: translate('Pick assessment') },
    },
    successMessage: translate('The assessment is picked.'),
    errorMessage: translate('Unable to pick the assessment.'),
    closeModal: false,
    refetch,
    invalidateQueries,
  });
  return { add, takeBackOwn, pick };
};
