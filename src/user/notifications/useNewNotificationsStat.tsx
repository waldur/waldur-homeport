import { BellIcon } from '@phosphor-icons/react';

import { useNotificationsSummary } from 'waldur-shell';
import { StatCardGridItem } from 'waldur-ui';

import { isFeatureVisible } from '@/features/connect';
import { UserFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

/**
 * The dashboard's count of notifications that arrived since the user last
 * opened the page; opening it moves that mark, so the count goes until more
 * arrive.
 */
export const useNewNotificationsStat = (): StatCardGridItem | null => {
  const enabled = isFeatureVisible(UserFeatures.show_notification_inbox);
  const count =
    useNotificationsSummary(enabled).data?.new_since_last_visit ?? 0;
  if (!enabled || !count) {
    return null;
  }
  return {
    label: translate('New notifications'),
    value: count,
    icon: <BellIcon weight="bold" />,
    link: { to: 'profile.notifications', label: translate('Open') },
  };
};
