import { ShareIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Invitation, userInvitationsSend } from 'waldur-js-client';

import { translate } from '@/i18n';
import { useBatchMutation } from '@/modal/useBatchMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useUser, useCustomer, useProject } from '@/workspace/hooks';

import { InvitationPolicyService } from './actions/InvitationPolicyService';
import {
  invitationCanBeSent,
  multiInvitationIsFirstSend,
  multiInvitationSendTitle,
  multiInvitationSendTooltip,
} from './invitationSend';

const sendContext = (user, customer, project, rows) =>
  rows.map((invitation) => ({
    state: invitation.state,
    canManage: InvitationPolicyService.canManageInvitation(
      { user, customer, project },
      invitation,
    ),
  }));

export const MultiResendAction = ({ rows, refetch }) => {
  const user = useUser();
  const customer = useCustomer();
  const project = useProject();

  const context = useMemo(
    () => sendContext(user, customer, project, rows),
    [user, customer, project, rows],
  );

  const disabled = useMemo(() => {
    return context.some(
      (row) => !row.canManage || !invitationCanBeSent(row.state),
    );
  }, [context]);

  const tooltip = useMemo(() => {
    return multiInvitationSendTooltip(context);
  }, [context]);

  const states = context.map((row) => row.state);
  const firstSend = multiInvitationIsFirstSend(states);

  const { mutate, isPending } = useBatchMutation<Invitation, void>({
    rows,
    refetch,
    mutationFn: (row) => userInvitationsSend({ path: { uuid: row.uuid } }),
    successMessage: firstSend
      ? translate('Invitations have been sent.')
      : translate('Invitations have been sent again.'),
    renderPartialSuccessMessage: (n) =>
      firstSend
        ? translate('{n} invitations have been sent.', { n })
        : translate('{n} invitations have been sent again.', { n }),
    errorMessage: firstSend
      ? translate('Unable to send invitations.')
      : translate('Unable to resend invitations.'),
    renderErrorMessage: (n) =>
      firstSend
        ? translate('{n} invitations could not be sent.', { n })
        : translate('{n} invitations could not be resent.', { n }),
  });

  return (
    <ActionItem
      title={multiInvitationSendTitle(states)}
      action={mutate}
      iconNode={<ShareIcon weight="bold" />}
      disabled={disabled || isPending}
      tooltip={tooltip}
    />
  );
};
