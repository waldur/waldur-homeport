import { ENV } from '@/core/config';
import { useOpenInvitationDialog } from '@/invitations/actions/useCreateInvitation';
import { isGrantReasonEnabled } from '@/permissions/grantReason';
import { Proposal } from '@/proposals/types';

/** What the shared pieces of a proposal's team take from the portal to add
 * and invite people. */
export const useProposalInvitation = (proposal: Proposal) => {
  const openInvitationDialog = useOpenInvitationDialog();
  return {
    deploymentRoles: ENV.roles,
    asksReason: isGrantReasonEnabled(),
    openInviteDialog: ({ roles, refetch }) =>
      openInvitationDialog({
        scope: proposal,
        roleTypes: ['proposal'],
        roles,
        refetch,
      }),
  };
};
