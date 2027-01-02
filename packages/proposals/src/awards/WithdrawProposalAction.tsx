import { ArrowUUpLeftIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, proposalProposalsWithdraw } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { BaseButton } from 'waldur-ui';

import { useArchivedCallReason } from '../archivedCall';
import { useRequestPresentation } from '../requests/requestPresentation';
import { isAwardResponseStep } from '../workflow/constants';
import {
  fetchProposalWorkflowStates,
  proposalWorkflowStatesKey,
} from '../workflow/queries';

const WITHDRAWABLE_STATES = ['submitted', 'in_review'];

/**
 * The applicant's way out of a submitted proposal while it is still being
 * evaluated. Once an award awaits their answer, declining it is the way out
 * instead, so the action steps aside for Accept/Decline then.
 */
export const WithdrawProposalAction: FC<{
  proposal: Proposal;
  /** The viewer may withdraw the proposal (canWithdrawProposal). */
  canWithdraw: boolean;
  refetch: () => void;
}> = ({ proposal, canWithdraw, refetch }) => {
  const archived = useArchivedCallReason();
  const { callVocabulary } = useRequestPresentation();
  const { data } = useQuery({
    queryKey: proposalWorkflowStatesKey(proposal.uuid),
    queryFn: () => fetchProposalWorkflowStates(proposal.uuid),
  });
  const awaitingAward = (data ?? []).some(
    (step) => step.status === 'active' && isAwardResponseStep(step),
  );

  const withdraw = useManagedMutation<any, any, { input?: string }>({
    mutationFn: (variables) =>
      proposalProposalsWithdraw({
        path: { uuid: proposal.uuid },
        body: { reason: variables.input ?? '' },
      }),
    refetch,
    confirmation: {
      title: callVocabulary
        ? translate('Withdraw proposal')
        : translate('Withdraw request'),
      body: callVocabulary
        ? translate(
            'Withdraw "{name}" from evaluation? Its evaluation stops, and the call managers are told. A withdrawn proposal cannot be resubmitted.',
            { name: proposal.name },
          )
        : translate(
            'Withdraw "{name}"? Its review stops, and you would need to request access again.',
            { name: proposal.name },
          ),
      options: {
        showInput: true,
        inputLabel: translate('Reason (optional)'),
        inputRequired: false,
      },
    },
    successMessage: callVocabulary
      ? translate('Proposal withdrawn.')
      : translate('Request withdrawn.'),
    errorMessage: callVocabulary
      ? translate('Unable to withdraw the proposal.')
      : translate('Unable to withdraw the request.'),
    invalidateQueries: [{ queryKey: proposalWorkflowStatesKey(proposal.uuid) }],
  });

  if (
    !canWithdraw ||
    !WITHDRAWABLE_STATES.includes(proposal.state) ||
    awaitingAward
  ) {
    return null;
  }

  return (
    <BaseButton
      variant="tertiary"
      onClick={() => withdraw.mutate()}
      disabled={!!archived}
      disabledReason={archived}
      pending={withdraw.isPending}
      className="w-full mt-1.5"
      iconNode={<ArrowUUpLeftIcon weight="bold" />}
      label={
        callVocabulary
          ? translate('Withdraw proposal')
          : translate('Withdraw request')
      }
      size="lg"
    />
  );
};
