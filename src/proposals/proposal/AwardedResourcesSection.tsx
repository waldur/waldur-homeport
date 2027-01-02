import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { FC, useCallback, useMemo } from 'react';
import {
  AwardedResource,
  proposalProposalsAwardedResourcesDestroy,
} from 'waldur-js-client';

import { AwardedResourcesTable, useAwardComparison } from 'waldur-proposals';
import { AccordionCard, BaseButton } from 'waldur-ui';

import { ENV } from '@/core/config';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import {
  AwardComparisonRow,
  awardDiffers,
  awardedResourcesKey,
  AWARDED_RESOURCES_SECTION_ID,
  isAwardSectionShown,
} from '@/proposals/awardedResources';
import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';
import { RankingRecommendation } from '@/proposals/round/ranking/RankingRecommendation';
import { Proposal } from '@/proposals/types';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';

import { useConfirmApplicantChange } from './actingForApplicant';
import { AwardedDuration } from './AwardedDuration';
import { OwnOfferingsNote } from './OwnOfferingsNote';
import { sectionOpenProps, useSectionOpenState } from './sectionOpen';

const AwardedResourceFormDialog = lazyComponent(() =>
  import('./AwardedResourceFormDialog').then((module) => ({
    default: module.AwardedResourceFormDialog,
  })),
);

const AwardItemActions: FC<{
  row: AwardedResource;
  proposal: Proposal;
}> = ({ row, proposal }) => {
  const { openDialog } = useModal();
  const confirmChange = useConfirmApplicantChange(proposal);
  const offering = row.requested_offering.offering_name;
  const edit = useCallback(async () => {
    const confirmed = await confirmChange(
      translate(
        'Change the amounts, plan or offering of {offering} in the award.',
        { offering },
      ),
      { applicantTold: false, title: translate('Change the award') },
    );
    if (!confirmed) return;
    openDialog(AwardedResourceFormDialog, {
      resolve: { proposal, awardedResource: row },
      size: 'lg',
    });
  }, [confirmChange, openDialog, proposal, row, offering]);
  const remove = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsAwardedResourcesDestroy({
        path: { uuid: proposal.uuid, obj_uuid: row.uuid },
      }),
    successMessage: translate('Awarded resource has been removed.'),
    errorMessage: translate('Unable to remove the awarded resource.'),
    invalidateQueries: [{ queryKey: awardedResourcesKey(proposal.uuid) }],
  });
  const confirmRemove = useCallback(async () => {
    const confirmed = await confirmChange(
      translate('Remove {offering} from the award.', { offering }),
      {
        applicantTold: false,
        title: translate('Remove awarded resource'),
        positiveButton: translate('Remove'),
        alwaysAsk: true,
      },
    );
    if (confirmed) remove.mutate();
  }, [confirmChange, offering, remove]);
  return (
    <ActionsDropdown row={row}>
      <ActionItem
        action={edit}
        title={translate('Edit')}
        iconNode={<PencilSimpleIcon weight="bold" />}
      />
      <RemovalActionItem
        action={confirmRemove}
        title={translate('Remove')}
        disabled={remove.isPending}
      />
    </ActionsDropdown>
  );
};

interface AwardedResourcesSectionProps {
  proposal: Proposal;
  /** Call manager (or staff) while the allocation decision is active. */
  editable: boolean;
  /** The allocation decision is still open, so the award may yet change. */
  decisionOpen?: boolean;
  /**
   * The decision is recorded but held for the round's publication; only the
   * call team is told.
   */
  decisionHeld?: boolean;
  /** Reloads the proposal, whose awarded duration the section may change. */
  refetch?: () => void;
}

/**
 * What the allocation decision grants, set against what was requested.
 *
 * The award starts as a copy of the request when the decision opens; the call
 * manager may then change amounts, move an item to another accepted offering
 * of the call, add or remove items until the decision is completed, and it is
 * what allocation provisions. Everyone else who may read it sees it read-only.
 * A viewer the backend refuses (applicant before release, reviewers) gets
 * nothing: the section is not theirs to see, which is not an error.
 */
export const AwardedResourcesSection: FC<AwardedResourcesSectionProps> = ({
  proposal,
  editable,
  decisionOpen,
  decisionHeld,
  refetch,
}) => {
  const openState = useSectionOpenState();
  const { openDialog } = useModal();
  const comparison = useAwardComparison(
    proposal.uuid,
    true,
    ENV.plugins?.WALDUR_CORE?.CURRENCY_NAME,
  );
  const { awards, requests, rows } = comparison;

  // A component identity per proposal, not per render: a fresh inline
  // component would remount every row's menu on each render.
  const rowActions = useMemo(
    () =>
      editable
        ? ({ row }: { row: AwardComparisonRow }) =>
            row.awarded ? (
              <AwardItemActions row={row.awarded} proposal={proposal} />
            ) : null
        : undefined,
    [editable, proposal],
  );

  const confirmChange = useConfirmApplicantChange(proposal);
  const openAdd = useCallback(async () => {
    const confirmed = await confirmChange(
      translate('Add an item to the award that the applicant did not request.'),
      { applicantTold: false, title: translate('Change the award') },
    );
    if (!confirmed) return;
    openDialog(AwardedResourceFormDialog, {
      resolve: { proposal },
      size: 'lg',
    });
  }, [confirmChange, openDialog, proposal]);

  // Nothing until the award has loaded: an applicant is refused it until the
  // decision is released, and a card shown meanwhile would tell them that a
  // decision is under way. Once loaded, the same rule as the page's progress
  // rail decides; a failure other than that refusal is reported.
  if (!awards.error && !isAwardSectionShown(awards.data, editable)) {
    return null;
  }

  const differs = rows ? awardDiffers(rows) : false;

  return (
    <AccordionCard
      id={AWARDED_RESOURCES_SECTION_ID}
      title={translate('Awarded resources')}
      subtitle={
        editable
          ? translate(
              'What the allocation decision grants. It starts as a copy of the request: change amounts, move an item to another offering of the call, or add and remove items.',
            )
          : decisionHeld
            ? translate(
                'Decided and held until the round publishes its results: what the allocation decision grants, beside the request. Reopen the decision to change it.',
              )
            : decisionOpen
              ? translate(
                  'Being decided: what the allocation decision grants so far, beside the request.',
                )
              : translate(
                  'What the allocation decision granted, beside the request.',
                )
      }
      actions={
        editable || differs ? (
          <div className="flex items-center gap-2.5">
            {differs && (
              <span className="text-warning font-semibold text-xs whitespace-nowrap">
                {translate('Differs from the request')}
              </span>
            )}
            {editable && (
              // Outline, as the team's Add when acting for the applicant:
              // a change to what they asked for, not the page's own task.
              <BaseButton
                label={translate('Add item')}
                iconNode={<PlusCircleIcon weight="bold" />}
                onClick={openAdd}
                variant="tertiary"
              />
            )}
          </div>
        ) : undefined
      }
      {...sectionOpenProps(openState, AWARDED_RESOURCES_SECTION_ID, true)}
    >
      <OwnOfferingsNote proposal={proposal} />
      <AwardedDuration
        proposal={proposal}
        editable={editable}
        refetch={refetch}
      />
      <RankingRecommendation
        proposalUuid={proposal.uuid}
        roundUuid={proposal.round?.uuid}
        awards={awards.data}
        requests={requests.data}
        editable={editable}
      />
      <PortalRequestPresentation>
        <AwardedResourcesTable
          proposalUuid={proposal.uuid}
          comparison={comparison}
          editable={editable}
          rowActions={rowActions}
        />
      </PortalRequestPresentation>
    </AccordionCard>
  );
};
