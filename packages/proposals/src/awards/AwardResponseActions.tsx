import { CheckCircleIcon, XCircleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  AwardedResource,
  Proposal,
  proposalProposalsCompleteWorkflowStep,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { AlertItem, BaseButton, useModal } from 'waldur-ui';

import { useRequestPresentation } from '../requests/requestPresentation';
import { isAwardResponseStep } from '../workflow/constants';
import {
  fetchProposalWorkflowStates,
  proposalWorkflowStatesKey,
} from '../workflow/queries';

import { AcceptAwardDialog, isOptionalItem } from './AcceptAwardDialog';
import { AllocationDecisionComment } from './AllocationDecisionComment';
import { AwardComparisonRow } from './awardComparison';
import { awardDiffers } from './awardedResources';

interface AwardResponseActionsProps {
  proposal: Proposal;
  /** The viewer answers for the applicant (actsForApplicant). */
  canAnswer: boolean;
  refetch: () => void;
  /** The award set against the request, once the applicant may read it. */
  awardRows?: AwardComparisonRow[];
}

// Applicant-facing accept/decline control for the award response: an applicant
// step whose outcomes are accepted / declined. The applicant either accepts the award
// (→ resources are provisioned) or declines it with a reason (→ the proposal is
// canceled). Any of the proposal's managers answers for the applicant, as the
// backend lets them: `canAnswer` surfaces the control only to them.
export const AwardResponseActions: FC<AwardResponseActionsProps> = ({
  proposal,
  canAnswer,
  refetch,
  awardRows,
}) => {
  const { callVocabulary } = useRequestPresentation();
  // What is provisioned on acceptance is the award, which the allocation
  // decision may have changed; the applicant should not accept thinking it is
  // their request.
  const hasAward = Boolean(awardRows?.length);
  const differs = hasAward && awardDiffers(awardRows);
  // Items the applicant may decline while accepting the rest: accepting such
  // an award asks which of them to keep.
  const awarded = useMemo(
    () =>
      (awardRows ?? [])
        .map((row) => row.awarded)
        .filter((item): item is AwardedResource => Boolean(item)),
    [awardRows],
  );
  const hasOptionalItems = awarded.some(isOptionalItem);
  const { openDialog } = useModal();

  const { data } = useQuery({
    queryKey: proposalWorkflowStatesKey(proposal.uuid),
    queryFn: () => fetchProposalWorkflowStates(proposal.uuid),
  });

  // The award response runs alone, but name it rather than take whichever
  // step happens to be active first.
  const activeStep = useMemo(
    () =>
      (data ?? []).find((s) => s.status === 'active' && isAwardResponseStep(s)),
    [data],
  );

  const isAwardStep = isAwardResponseStep(activeStep);

  const acceptAward = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsCompleteWorkflowStep({
        path: { uuid: proposal.uuid },
        body: { step_uuid: activeStep!.uuid, outcome: 'accepted' },
      }),
    refetch,
    confirmation: {
      title: callVocabulary ? translate('Accept award') : translate('Accept'),
      body: hasAward
        ? differs
          ? translate(
              'Accept "{name}"? The awarded resources will be provisioned. They differ from what was requested; see Awarded resources.',
              { name: proposal.name },
            )
          : translate(
              'Accept "{name}"? The awarded resources will be provisioned.',
              { name: proposal.name },
            )
        : callVocabulary
          ? translate(
              'Accept the award for "{name}"? The requested resources will be provisioned.',
              { name: proposal.name },
            )
          : translate(
              'Accept "{name}"? The requested resources will be provisioned.',
              { name: proposal.name },
            ),
    },
    successMessage: callVocabulary
      ? translate('Award accepted.')
      : translate('Request accepted.'),
    errorMessage: callVocabulary
      ? translate('Unable to accept the award.')
      : translate('Unable to accept the request.'),
    invalidateQueries: [{ queryKey: proposalWorkflowStatesKey(proposal.uuid) }],
  });

  const declineAward = useManagedMutation<any, any, { input: string }>({
    mutationFn: (variables) =>
      proposalProposalsCompleteWorkflowStep({
        path: { uuid: proposal.uuid },
        body: {
          step_uuid: activeStep!.uuid,
          outcome: 'declined',
          outcome_reason: variables.input,
        },
      }),
    refetch,
    confirmation: {
      title: callVocabulary ? translate('Decline award') : translate('Decline'),
      body: callVocabulary
        ? translate(
            'Decline the award for "{name}"? The proposal will be canceled.',
            { name: proposal.name },
          )
        : translate('Decline "{name}"? The request will be withdrawn.', {
            name: proposal.name,
          }),
      options: {
        showInput: true,
        inputLabel: translate('Reason for declining'),
        inputPlaceholder: callVocabulary
          ? translate('Enter a reason for declining the award')
          : translate('Enter a reason for declining'),
        inputRequired: true,
      },
    },
    successMessage: callVocabulary
      ? translate('Award declined.')
      : translate('Request declined.'),
    errorMessage: callVocabulary
      ? translate('Unable to decline the award.')
      : translate('Unable to decline the request.'),
    invalidateQueries: [{ queryKey: proposalWorkflowStatesKey(proposal.uuid) }],
  });

  if (!canAnswer || !isAwardStep) return null;

  return (
    <>
      <AllocationDecisionComment
        proposalUuid={proposal.uuid}
        className="mt-1.5"
      />
      {differs && (
        <AlertItem
          variant="warning"
          type="floating"
          className="mt-1.5"
          title={translate('The award differs from your request')}
          body={translate(
            'Compare the amounts and offerings under Awarded resources before you respond.',
          )}
        />
      )}
      <BaseButton
        variant="primary"
        onClick={() =>
          hasOptionalItems
            ? openDialog(AcceptAwardDialog, {
                resolve: {
                  proposal,
                  stepUuid: activeStep!.uuid,
                  awarded,
                  callVocabulary,
                  refetch,
                },
              })
            : acceptAward.mutate()
        }
        pending={acceptAward.isPending}
        className="w-full mt-1.5"
        iconNode={<CheckCircleIcon weight="bold" />}
        label={callVocabulary ? translate('Accept award') : translate('Accept')}
        size="lg"
      />
      <BaseButton
        variant="danger"
        onClick={() => declineAward.mutate()}
        pending={declineAward.isPending}
        className="w-full mt-1.5"
        iconNode={<XCircleIcon weight="bold" />}
        label={
          callVocabulary ? translate('Decline award') : translate('Decline')
        }
        size="lg"
      />
    </>
  );
};
