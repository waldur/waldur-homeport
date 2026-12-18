import { BellIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { translate } from 'waldur-i18n-runtime';
import { myNotificationsSummaryRetrieve } from 'waldur-js-client';
import { IconButton } from 'waldur-ui';

/** Shared by the button and whatever changes the unread count. */
export const MY_NOTIFICATIONS_SUMMARY_KEY = ['my-notifications-summary'];

/** The user's summary of notifications: unread, and new since last visit. */
export const useNotificationsSummary = (enabled = true) =>
  useQuery({
    queryKey: MY_NOTIFICATIONS_SUMMARY_KEY,
    queryFn: () =>
      myNotificationsSummaryRetrieve({ throwOnError: true }).then(
        (response) => response.data,
      ),
    // Read on load and again when the tab comes back into focus.
    refetchOnWindowFocus: true,
    enabled,
  });

/**
 * The top-bar button to the user's notifications, the same in the portal
 * and every app, with the header's dot while any is unread.
 */
export const NotificationsButton = ({ onClick }: { onClick: () => void }) => {
  const unseen = useNotificationsSummary().data?.unseen ?? 0;
  return (
    <IconButton
      icon={<BellIcon weight="bold" />}
      label={
        unseen
          ? translate('Notifications, {count} unread', { count: unseen })
          : translate('Notifications')
      }
      hasIndicator={unseen > 0}
      onClick={onClick}
    />
  );
};
