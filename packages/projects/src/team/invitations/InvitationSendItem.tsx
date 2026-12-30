import { ShareIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { userInvitationsSend } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { MenuActionItem } from 'waldur-ui';

import { invitationConfirmation } from './invitationConfirmation';
import {
  invitationCanBeSent,
  invitationSendErrorMessage,
  invitationSendQuestion,
  invitationSendSuccessMessage,
  invitationSendTitle,
  invitationSendTooltip,
} from './invitationSend';
import { InvitationItemProps } from './types';

/** Sends an invitation, or sends it again. */
export const InvitationSendItem: FC<InvitationItemProps> = ({
  invitation,
  refetch,
  canManage,
  confirmationNote,
}) => {
  const { uuid, state, email } = invitation;
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => userInvitationsSend({ path: { uuid } }),
    successMessage: invitationSendSuccessMessage(state),
    errorMessage: invitationSendErrorMessage(state),
    refetch,
    confirmation: confirmationNote
      ? invitationConfirmation(
          invitationSendQuestion(state, email),
          confirmationNote,
          invitationSendTitle(state),
        )
      : undefined,
  });

  return (
    <MenuActionItem
      action={mutate}
      label={invitationSendTitle(state)}
      iconNode={<ShareIcon weight="bold" />}
      disabled={!canManage || !invitationCanBeSent(state) || isPending}
      tooltip={invitationSendTooltip(state, canManage)}
    />
  );
};
