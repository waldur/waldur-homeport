import {
  AtIcon,
  MapPinLineIcon,
  PhoneCallIcon,
  UserSquareIcon,
} from '@phosphor-icons/react';
import { useMemo } from 'react';
import { User } from 'waldur-js-client';

import { StateIndicator } from '@/core/StateIndicator';
import { formatPhoneNumber } from '@/core/utils';
import { PublicDashboardHero } from '@/dashboard/hero/PublicDashboardHero';
import { getItemAbbreviation } from '@/navigation/workspace/context-selector/utils';
import { useUser } from '@/workspace/hooks';

import { ServiceAccountBadge } from '../ServiceAccountBadge';
import { formatUserIsActive } from '../support/utils';

import { UserActions } from './UserActions';

export const UserProfile = ({
  user,
  className,
}: {
  user: User;
  className?: string;
}) => {
  const currentUser = useUser();
  const showStatus = currentUser?.is_staff || currentUser?.is_support;
  const abbreviation = useMemo(
    () => getItemAbbreviation(user, 'full_name'),
    [user],
  );
  return (
    <PublicDashboardHero
      hideQuickSection
      logo={user.image}
      logoAlt={abbreviation}
      logoCircle
      cardBordered
      className={className}
      title={
        <div className="flex flex-wrap gap-3 mb-2.5">
          <h3 className="mb-0">{user.full_name}</h3>
          {user.is_service_account && (
            <div>
              <ServiceAccountBadge show />
            </div>
          )}
          {(showStatus || user.is_staff || user.is_support) && (
            <div>
              <StateIndicator
                label={formatUserIsActive(user)}
                variant={user.is_active ? 'success' : 'danger'}
                tone="outline"
                shape="pill"
                hasBullet
              />
            </div>
          )}
        </div>
      }
      actions={<UserActions user={user} />}
    >
      <div className="flex items-center self-stretch gap-x-3 gap-y-2 page-sm:gap-4 flex-wrap text-quaternary leading-none">
        {user.job_title && (
          <span className="whitespace-nowrap">
            <UserSquareIcon size={18} weight="duotone" className="me-1" />
            {user.job_title}
          </span>
        )}
        {user.organization && (
          <span className="whitespace-nowrap">
            <MapPinLineIcon size={18} weight="duotone" className="me-1" />
            {user.organization}
          </span>
        )}
        {user.email && (
          <span className="whitespace-nowrap">
            <AtIcon size={18} weight="duotone" className="me-1" />
            {user.email}
          </span>
        )}
        {user.phone_number && (
          <span className="whitespace-nowrap">
            <PhoneCallIcon size={18} weight="duotone" className="me-1" />
            {formatPhoneNumber(user.phone_number)}
          </span>
        )}
      </div>
    </PublicDashboardHero>
  );
};
