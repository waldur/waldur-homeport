import { ProhibitIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { userInvitationsCancel } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { Menu } from 'waldur-ui';

import { invitationConfirmation } from './invitationConfirmation';
import { InvitationItemProps } from './types';

const invitationCanBeCanceled = (state: string) =>
  state === 'pending' || state === 'project';

const getTooltip = (state: string, canManage: boolean) => {
  if (!canManage) {
    return translate("You don't have permission to cancel this invitation.");
  }
  if (!invitationCanBeCanceled(state)) {
    return translate('Only pending or planned invitations can be canceled.');
  }
};

/** Cancels an invitation nobody has accepted yet. */
export const InvitationCancelItem: FC<InvitationItemProps> = ({
  invitation,
  refetch,
  canManage,
  confirmationNote,
}) => {
  const { uuid, state, email } = invitation;
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => userInvitationsCancel({ path: { uuid } }),
    successMessage: translate('Invitation has been canceled.'),
    errorMessage: translate('Unable to cancel invitation.'),
    refetch,
    confirmation: confirmationNote
      ? invitationConfirmation(
          translate(
            'Are you sure you want to cancel the invitation to {email}?',
            { email },
          ),
          confirmationNote,
          translate('Cancel invitation'),
        )
      : undefined,
  });

  return (
    <Menu.Item
      onSelect={() => mutate()}
      icon={<ProhibitIcon weight="bold" />}
      disabled={!canManage || !invitationCanBeCanceled(state) || isPending}
      tooltip={getTooltip(state, canManage)}
    >
      {translate('Cancel')}
    </Menu.Item>
  );
};
