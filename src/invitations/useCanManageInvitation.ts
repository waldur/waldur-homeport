import { Invitation } from 'waldur-js-client';

import { useCustomer, useProject, useUser } from '@/workspace/hooks';

import { InvitationPolicyService } from './actions/InvitationPolicyService';

/** Whether the viewer may resend and cancel an invitation: the team
 * permission of its scope, in the current organization and project. */
export const useCanManageInvitation = () => {
  const user = useUser();
  const customer = useCustomer();
  const project = useProject();
  return (invitation: Invitation) =>
    InvitationPolicyService.canManageInvitation(
      { user, customer, project },
      invitation,
    );
};
