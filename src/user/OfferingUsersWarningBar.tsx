import { XIcon } from '@phosphor-icons/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useState } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { ServiceProviderCommentText } from '@/marketplace/resources/details/ServiceProviderCommentText';
import { LayoutWarningBar } from '@/navigation/LayoutWarningBar';
import { router } from '@/router';
import { useUser } from '@/workspace/hooks';

import { usePendingOfferingUsers } from './hooks/usePendingOfferingUsers';
import { hasServiceProviderComment } from './offeringUserAttention';
import {
  getAttentionSignature,
  readDismissedSignature,
  writeDismissedSignature,
} from './offeringUsersWarningBarDismissal';

/** The page the bar links to already lists these accounts. */
const REMOTE_ACCOUNTS_STATE = 'profile-remote-accounts';

/**
 * Pages that show the account's comment themselves
 * (ServiceProviderCommentWarningBar), where this bar would repeat it.
 */
const HIDDEN_ON_STATES = [
  REMOTE_ACCOUNTS_STATE,
  'marketplace-resource-details',
];

export const OfferingUsersWarningBar: FC = () => {
  const { state } = useCurrentStateAndParams();
  const user = useUser();
  const { data: pendingUsers, isLoading } = usePendingOfferingUsers();
  // Set on dismiss, so the bar hides without waiting for storage to be re-read.
  const [dismissedNow, setDismissedNow] = useState<string | null>(null);

  if (
    !user?.uuid ||
    HIDDEN_ON_STATES.includes(state.name) ||
    isLoading ||
    !pendingUsers ||
    pendingUsers.length === 0
  ) {
    return null;
  }

  const signature = getAttentionSignature(pendingUsers);
  if (
    signature === dismissedNow ||
    signature === readDismissedSignature(user.uuid)
  ) {
    return null;
  }

  const handleDismiss = () => {
    writeDismissedSignature(user.uuid, signature);
    setDismissedNow(signature);
  };

  const handleViewAccounts = () => {
    router.stateService.go(REMOTE_ACCOUNTS_STATE, {
      filterAttention: true,
    });
  };

  const actions = (
    <>
      <BaseButton
        variant="tertiary"
        onClick={handleViewAccounts}
        label={translate('View accounts')}
        size="sm"
      />
      <BaseButton
        variant="tertiary"
        onClick={handleDismiss}
        iconNode={<XIcon weight="bold" />}
        size="sm"
        aria-label={translate('Dismiss')}
        tooltip={translate('Dismiss until something changes')}
      />
    </>
  );

  const [single] = pendingUsers;
  if (pendingUsers.length === 1 && hasServiceProviderComment(single)) {
    return (
      <LayoutWarningBar
        title={translate('Message from the service provider of {offering}:', {
          offering: single.offering_name,
        })}
        actions={actions}
      >
        <ServiceProviderCommentText
          comment={single.service_provider_comment}
          commentUrl={single.service_provider_comment_url}
        />
      </LayoutWarningBar>
    );
  }

  const count = pendingUsers.length;
  return (
    <LayoutWarningBar
      title={translate('Action required for some accounts.')}
      actions={actions}
    >
      {count === 1
        ? translate(
            'You have {count} account that needs your attention or has a message from the service provider.',
            { count },
          )
        : translate(
            'You have {count} accounts that need your attention or have a message from the service provider.',
            { count },
          )}
    </LayoutWarningBar>
  );
};
