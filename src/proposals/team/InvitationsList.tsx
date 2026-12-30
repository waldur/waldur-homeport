import { ComponentProps, FC } from 'react';

import { TeamInvitationsList } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { useCanManageInvitation } from '@/invitations/useCanManageInvitation';
import { RoleField } from '@/user/affiliations/RoleField';
import { useUser } from '@/workspace/hooks';

type InvitationsListProps = Omit<
  ComponentProps<typeof TeamInvitationsList>,
  'roles' | 'renderRole' | 'canManageRow' | 'canDelete' | 'mailFooter'
> & {
  /** Set where the scope has rules of its own for who manages its
   * invitations; otherwise the scope's team permission decides. */
  canManage?: boolean;
};

const renderRole = (row) => <RoleField row={row} />;

/** The shared list of invitations, with the portal's roles and its check of
 * who may manage them. */
export const InvitationsList: FC<InvitationsListProps> = ({
  canManage,
  ...props
}) => {
  const user = useUser();
  const canManageInvitation = useCanManageInvitation();
  return (
    <TeamInvitationsList
      {...props}
      roles={ENV.roles}
      renderRole={renderRole}
      canManageRow={(row) => canManage ?? canManageInvitation(row)}
      canDelete={user?.is_staff}
      mailFooter={ENV.plugins.WALDUR_CORE.COMMON_FOOTER_TEXT}
    />
  );
};
