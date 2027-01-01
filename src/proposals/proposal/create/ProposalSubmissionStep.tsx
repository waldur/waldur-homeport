import { useRouter } from '@uirouter/react';
import { FC, PropsWithChildren, useCallback } from 'react';
import { ProposalReview } from 'waldur-js-client';

import { ProposalDraftForm } from 'waldur-proposals';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import { useBlockLeaving } from '@/form/NavigationBlocker';
import { SidebarLayout } from '@/form/SidebarLayout';
import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';
import { requestListState } from '@/proposals/presentation';

import {
  applicantChangeNote,
  useActingForApplicant,
  useConfirmApplicantChange,
} from '../actingForApplicant';

import { ComplianceCardStep } from './ComplianceCardStep';
import { DeleteDraftAction } from './DeleteDraftAction';
import { ProposalSidebar } from './ProposalSidebar';
import { createProposalSteps } from './steps';

const LAYOUT = {
  Container: ({ children }: PropsWithChildren) => (
    <SidebarLayout.Container fluid>{children}</SidebarLayout.Container>
  ),
  Body: SidebarLayout.Body,
  Sidebar: SidebarLayout.Sidebar,
};

/** The shared form, in the portal's page, with its sections and wording. */
export const ProposalSubmissionStep: FC<{
  proposal;
  call?;
  reviews?: ProposalReview[];
  refetch;
  /** Whether the viewer may submit, not only edit, the proposal. */
  canSubmitProposal?: boolean;
}> = ({ proposal, call, reviews, refetch, canSubmitProposal }) => {
  const router = useRouter();
  // Staff or the call team editing a submitted proposal whose changes were
  // asked for: every save changes what the applicant submitted.
  const actingForApplicant = useActingForApplicant(proposal);
  const confirmApplicantChange = useConfirmApplicantChange(proposal);
  const block = useBlockLeaving('proposals.manage-proposal');
  // Leave the edit page rather than mutating it in place: on submit the
  // proposal flips out of 'draft', which would swap the form for the
  // read-only view and pop the stepper in above — a jarring live update.
  // Send the applicant to their proposals list instead.
  const onSubmitted = useCallback(() => {
    router.stateService.go(requestListState());
  }, [router]);
  return (
    <PortalRequestPresentation>
      <ProposalDraftForm
        proposal={proposal}
        call={call}
        reviews={reviews}
        refetch={refetch}
        canSubmitProposal={canSubmitProposal}
        scienceDomainsEnabled={isFeatureVisible(ProjectFeatures.science_domain)}
        createSteps={createProposalSteps}
        cardComponent={ComplianceCardStep}
        Layout={LAYOUT}
        Sidebar={ProposalSidebar}
        block={block}
        onSubmitted={onSubmitted}
        deleteAction={<DeleteDraftAction proposal={proposal} />}
        changeNote={actingForApplicant ? applicantChangeNote() : undefined}
        confirmChange={confirmApplicantChange}
      />
    </PortalRequestPresentation>
  );
};
