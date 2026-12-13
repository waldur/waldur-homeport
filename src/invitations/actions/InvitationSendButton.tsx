import { ShareIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { userInvitationsSend } from 'waldur-js-client';

import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useUser, useCustomer, useProject } from '@/workspace/hooks';

import {
  invitationCanBeSent,
  invitationSendErrorMessage,
  invitationSendSuccessMessage,
  invitationSendTitle,
  invitationSendTooltip,
} from '../invitationSend';

import { InvitationPolicyService } from './InvitationPolicyService';

export const InvitationSendButton = ({ row, refetch }) => {
  const user = useUser();
  const customer = useCustomer();
  const project = useProject();

  const canManage = InvitationPolicyService.canManageInvitation(
    { user, customer, project },
    row,
  );

  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => userInvitationsSend({ path: { uuid: row.uuid } }),
    successMessage: invitationSendSuccessMessage(row.state),
    errorMessage: invitationSendErrorMessage(row.state),
    refetch,
  });

  const isDisabled = useMemo(() => {
    return !canManage || !invitationCanBeSent(row.state);
  }, [canManage, row.state]);

  const tooltip = useMemo(() => {
    return invitationSendTooltip(row.state, canManage);
  }, [canManage, row.state]);

  return (
    <ActionItem
      action={mutate}
      title={invitationSendTitle(row.state)}
      iconNode={<ShareIcon weight="bold" />}
      disabled={isDisabled || isPending}
      tooltip={tooltip}
    />
  );
};
