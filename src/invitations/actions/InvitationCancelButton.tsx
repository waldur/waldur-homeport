import { ProhibitIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { userInvitationsCancel } from 'waldur-js-client';

import { Menu } from 'waldur-ui';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useUser, useCustomer, useProject } from '@/workspace/hooks';

import { invitationConfirmation } from './invitationConfirmation';
import { InvitationPolicyService } from './InvitationPolicyService';
import { InvitationActionProps } from './types';

export const InvitationCancelButton: FC<InvitationActionProps> = ({
  row,
  refetch,
  canManage: canManageScope,
  confirmationNote,
}) => {
  const user = useUser();
  const customer = useCustomer();
  const project = useProject();

  const canManage =
    canManageScope ??
    InvitationPolicyService.canManageInvitation(
      { user, customer, project },
      row,
    );

  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => userInvitationsCancel({ path: { uuid: row.uuid } }),
    successMessage: translate('Invitation has been canceled.'),
    errorMessage: translate('Unable to cancel invitation.'),
    refetch,
    confirmation: confirmationNote
      ? invitationConfirmation(
          translate(
            'Are you sure you want to cancel the invitation to {email}?',
            {
              email: row.email,
            },
          ),
          confirmationNote,
          translate('Cancel invitation'),
        )
      : undefined,
  });

  const isDisabled = useMemo(() => {
    if (!canManage) {
      return true;
    }
    if (row.state !== 'pending' && row.state !== 'project') {
      return true;
    }
    return false;
  }, [canManage, row.state]);

  const tooltip = useMemo(() => {
    if (!canManage) {
      return translate("You don't have permission to cancel this invitation.");
    }

    if (row.state !== 'pending' && row.state !== 'project') {
      return translate('Only pending or planned invitations can be canceled.');
    }
  }, [canManage, row.state]);

  return (
    <Menu.Item
      onSelect={() => mutate()}
      icon={<ProhibitIcon weight="bold" />}
      disabled={isDisabled || isPending}
      tooltip={tooltip}
    >
      {translate('Cancel')}
    </Menu.Item>
  );
};
