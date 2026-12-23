import {
  ChatTeardropTextIcon,
  EnvelopeSimpleIcon,
  GearSixIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { MyNotification } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { isChatNotificationsEnabled } from '@/matrix/utils';
import { useModal } from '@/modal/actions';
import { ActionItem } from '@/resource/actions/ActionItem';
import { router } from '@/router';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { getProtectedFieldProps } from '@/user/support/getProtectedFieldProps';
import { useUser } from '@/workspace/hooks';

import { getScopeLink } from './scopeLinks';

const UserEmailChangeDialog = lazyComponent(() =>
  import('@/user/support/UserEmailChangeDialog').then((module) => ({
    default: module.UserEmailChangeDialog,
  })),
);
const ActiveInvitationsDialog = lazyComponent(() =>
  import('@/user/dashboard/ActiveInvitationsDialog').then((module) => ({
    default: module.ActiveInvitationsDialog,
  })),
);
const ChatNotificationSettingsDialog = lazyComponent(() =>
  import('@/matrix/chat/ChatNotificationSettingsDialog').then((module) => ({
    default: module.ChatNotificationSettingsDialog,
  })),
);

const INVITATIONS = [
  'users.invitation_created',
  'users.call_invitation_created',
  'users.proposal_invitation_created',
];

/**
 * The row's menu: the object the notification is about, and for one whose
 * link was removed (it only works from the email), where to do the same
 * again in the portal. Approval and staff mails have nothing to redo.
 */
export const NotificationRowActions = ({
  row,
  refetch,
}: {
  row: MyNotification;
  refetch: () => void;
}) => {
  const { openDialog } = useModal();
  const user = useUser();
  const link = getScopeLink(row);
  const key = row.redacted ? row.notification_key : null;

  const again =
    key === 'structure.change_email_request' &&
    // As on the profile: an address an identity provider set, or one this
    // site locks, cannot be changed here.
    !getProtectedFieldProps(user, 'email', false, user.email).isProtected ? (
      <ActionItem
        title={translate('Change email again')}
        iconNode={<EnvelopeSimpleIcon weight="bold" />}
        action={() =>
          openDialog(UserEmailChangeDialog, {
            resolve: { user, isProtected: false },
            size: 'sm',
          })
        }
      />
    ) : INVITATIONS.includes(key) ? (
      <ActionItem
        title={translate('View your invitations')}
        iconNode={<UsersThreeIcon weight="bold" />}
        action={() =>
          openDialog(ActiveInvitationsDialog, { resolve: { user }, size: 'lg' })
        }
      />
    ) : key === 'proposal.reviewer_invitation' ? (
      <ActionItem
        title={translate('Open review invitations')}
        iconNode={<ChatTeardropTextIcon weight="bold" />}
        action={() => router.stateService.go('reviews-invitations')}
      />
    ) : key === 'matrix_chat.chat_digest' && isChatNotificationsEnabled() ? (
      <ActionItem
        title={translate('Chat email settings')}
        iconNode={<GearSixIcon weight="bold" />}
        action={() =>
          openDialog(ChatNotificationSettingsDialog, { size: 'lg' })
        }
      />
    ) : null;

  if (!link && !again) {
    return null;
  }
  return (
    <ActionsDropdown row={row} refetch={refetch}>
      {link ? (
        <ActionItem
          title={link.label}
          iconNode={link.icon}
          action={() => router.stateService.go(link.state, link.params)}
        />
      ) : null}
      {again}
    </ActionsDropdown>
  );
};
