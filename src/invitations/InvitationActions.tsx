import { FC, ReactNode } from 'react';

import { ActionsDropdown } from '@/table/ActionsDropdown';
import { useUser } from '@/workspace/hooks';

import { InvitationCancelButton } from './actions/InvitationCancelButton';
import { InvitationSendButton } from './actions/InvitationSendButton';
import { InvitationDeleteButton } from './InvitationDeleteButton';

interface InvitationActionsProps {
  invitation;
  refetch;
  /** Set where the scope has rules of its own for who manages its
   * invitations; otherwise the scope's team permission decides. */
  canManage?: boolean;
  /** Given, Resend and Cancel are confirmed first, with this note. */
  confirmationNote?: ReactNode;
}

export const InvitationActions: FC<InvitationActionsProps> = ({
  invitation,
  refetch,
  canManage,
  confirmationNote,
}) => {
  const user = useUser();
  return (
    <ActionsDropdown
      row={invitation}
      refetch={refetch}
      data={{ canManage, confirmationNote }}
      actions={[
        InvitationSendButton,
        InvitationCancelButton,
        user.is_staff ? InvitationDeleteButton : null,
      ].filter(Boolean)}
    />
  );
};
