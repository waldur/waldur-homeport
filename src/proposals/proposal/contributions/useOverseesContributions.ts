import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { isOnProposalTeam } from '@/proposals/team/teamRules';
import { Proposal } from '@/proposals/types';
import { useUser } from '@/workspace/hooks';

/** Whether the viewer oversees the proposal's contributions: staff, and the
 *  call's managers and organisers, never from the applicant team. */
export const useOverseesContributions = (proposal: Proposal): boolean => {
  const user = useUser();
  if (user?.is_staff) return true;
  if (isOnProposalTeam(user, proposal)) return false;
  return Boolean(
    hasPermission(user, {
      permission: PermissionEnum.APPROVE_AND_REJECT_PROPOSALS,
      scopeId: proposal.call_uuid,
      callOrganizerId: proposal.call_managing_organisation_uuid,
    }),
  );
};
