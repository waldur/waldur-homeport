import { ShareIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { userInvitationsSend } from 'waldur-js-client';

import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useUser, useCustomer, useProject } from '@/workspace/hooks';

import {
  invitationCanBeSent,
  invitationSendErrorMessage,
  invitationSendQuestion,
  invitationSendSuccessMessage,
  invitationSendTitle,
  invitationSendTooltip,
} from '../invitationSend';

import { invitationConfirmation } from './invitationConfirmation';
import { InvitationPolicyService } from './InvitationPolicyService';
import { InvitationActionProps } from './types';

export const InvitationSendButton: FC<InvitationActionProps> = ({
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
    mutationFn: () => userInvitationsSend({ path: { uuid: row.uuid } }),
    successMessage: invitationSendSuccessMessage(row.state),
    errorMessage: invitationSendErrorMessage(row.state),
    refetch,
    confirmation: confirmationNote
      ? invitationConfirmation(
          invitationSendQuestion(row.state, row.email),
          confirmationNote,
          invitationSendTitle(row.state),
        )
      : undefined,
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
