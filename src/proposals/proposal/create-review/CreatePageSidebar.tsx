import { FC, useMemo } from 'react';
import { proposalReviewsReject } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';
import { StepDefinition } from 'waldur-wizard';

import { Panel } from '@/core/Panel';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ScrollSpyNav } from '@/navigation/ScrollSpyNav';
import { useArchivedCallReason } from '@/proposals/archivedCall';
import { useCallFixedDuration } from '@/proposals/callQueries';
import { ProposalCostTotal } from '@/proposals/ProposalCostTotal';
import { Proposal, ProposalReview } from '@/proposals/types';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';
import {
  getReviewActionsLockedReason,
  isReviewInFinalState,
} from '@/proposals/utils';
import { useUser } from '@/workspace/hooks';

import { SubmitReviewDialog } from './SubmitReviewDialog';

interface CreatePageSidebarProps {
  /** The sections rendered on the page, in order. */
  steps: StepDefinition[];
  review: ProposalReview;
  /** Whose requests the summary totals. */
  proposal: Proposal;
  refetch?(): void;
}

export const CreatePageSidebar: FC<CreatePageSidebarProps> = ({
  steps,
  review,
  proposal,
  refetch,
}) => {
  const archived = useArchivedCallReason();
  const user = useUser();
  // A call manager opens the review too, but only its reviewer (or staff)
  // may act on it: the buttons stay, disabled, to say who can.
  const lockedReason = archived || getReviewActionsLockedReason(user, review);
  const { openDialog } = useModal();
  // A stable identity matters: ScrollSpyNav re-derives the sections it
  // tracks whenever this array changes.
  const tabs = useMemo(
    () => steps.map((step) => ({ key: step.id, title: step.label })),
    [steps],
  );
  // The applicant sees this total beside their own form; a reviewer weighing
  // the proposal needs the same figure, and the steps below only show the
  // per-row costs.
  const { data: resourceRows } = useProposalResourceRows(proposal?.uuid);
  const fixedDurationDays = useCallFixedDuration(proposal?.call_uuid);

  const rejectMutation = useManagedMutation<any, any, void>({
    mutationFn: () => proposalReviewsReject({ path: { uuid: review.uuid } }),
    successMessage: translate('Review has been declined.'),
    errorMessage: translate('Unable to decline review.'),
    refetch,
    confirmation: {
      title: translate('Decline review'),
      body: review
        ? translate(
            'Are you sure you want to decline the review of {name}?',
            {
              name: <b>{review.proposal_name}</b>,
            },
            formatJsxTemplate,
          )
        : undefined,
    },
  });
  return (
    <>
      <Panel title={translate('Progress')} cardBordered className="mb-4">
        <ScrollSpyNav items={tabs} />
      </Panel>
      <ProposalCostTotal
        rows={resourceRows || []}
        fixedDurationDays={fixedDurationDays}
        chosenDurationMonths={proposal?.requested_duration_months}
        panel
      />
      {review && !isReviewInFinalState(review.state) && (
        <>
          <BaseButton
            onClick={() =>
              openDialog(SubmitReviewDialog, { resolve: { review, refetch } })
            }
            label={translate('Submit review')}
            disabled={!!lockedReason}
            disabledReason={lockedReason}
            variant="primary"
            className="w-full mt-1.5"
            size="lg"
          />
          <BaseButton
            onClick={() => rejectMutation.mutate()}
            disabled={!!lockedReason}
            disabledReason={lockedReason}
            label={translate('Decline review')}
            variant="danger"
            className="w-full mt-1.5"
            pending={rejectMutation.isPending}
            size="lg"
          />
        </>
      )}
    </>
  );
};
