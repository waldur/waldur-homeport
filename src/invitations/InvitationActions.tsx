import { FC, ReactNode } from 'react';

import { InvitationMenu } from 'waldur-projects';

import { useUser } from '@/workspace/hooks';

import { useCanManageInvitation } from './useCanManageInvitation';

interface InvitationActionsProps {
  invitation;
  refetch;
  /** Set where the scope has rules of its own for who manages its
   * invitations; otherwise the scope's team permission decides. */
  canManage?: boolean;
  /** Given, Resend and Cancel are confirmed first, with this note. */
  confirmationNote?: ReactNode;
}

/** The shared invitation menu, with the portal's check of who may use it. */
export const InvitationActions: FC<InvitationActionsProps> = ({
  invitation,
  refetch,
  canManage,
  confirmationNote,
}) => {
  const user = useUser();
  const canManageInvitation = useCanManageInvitation();
  return (
    <InvitationMenu
      invitation={invitation}
      refetch={refetch}
      canManage={canManage ?? canManageInvitation(invitation)}
      canDelete={user.is_staff}
      confirmationNote={confirmationNote}
    />
  );
};
