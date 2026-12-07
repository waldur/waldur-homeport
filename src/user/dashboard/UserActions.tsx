import { ChatCircleTextIcon, HeadsetIcon } from '@phosphor-icons/react';
import { User } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { Link } from '@/core/Link';
import { useHeroActionSize } from '@/dashboard/hero/PublicDashboardHero';
import { translate } from '@/i18n';
import { hasSupport } from '@/issues/hooks';
import { useStaffRequest } from '@/issues/staff-request/useStaffRequest';
import { VersionHistoryButton } from '@/version-history';

interface UserActionsProps {
  user?: User;
}

export const UserActions = ({ user }: UserActionsProps) => {
  const showIssues = hasSupport();
  const staffRequest = useStaffRequest(user);
  const size = useHeroActionSize();
  return (
    <div className="flex flex-wrap gap-1.5">
      {showIssues && (
        <Link state="profile.issues" buttonVariant="tertiary" buttonSize={size}>
          <HeadsetIcon weight="bold" size={20} />
          {translate('Support')}
        </Link>
      )}
      {staffRequest.canOpen && (
        <BaseButton
          label={translate('Open support request')}
          onClick={staffRequest.open}
          iconNode={<ChatCircleTextIcon weight="bold" />}
          variant="secondary"
          size={size}
          disabled={!user.is_active}
          tooltip={
            !user.is_active
              ? translate('A deactivated user cannot see or answer a request.')
              : undefined
          }
        />
      )}
      {user && (
        <VersionHistoryButton
          entityType="user"
          entityUuid={user.uuid}
          entityName={user.full_name}
          size={size}
        />
      )}
    </div>
  );
};
