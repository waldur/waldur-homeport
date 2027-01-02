import { ListChecksIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import {
  marketplaceProjectUpdateRequestsCount,
  projectPermissionsReviewsCount,
} from 'waldur-js-client';

import { IconButton } from 'waldur-ui';

import { fetchResultCount } from '@/core/api';
import { lazyComponent } from '@/core/lazyComponent';
import { useDrawer, useIsDrawerOpenWith } from '@/drawer/actions';
import { DrawerExpandToolbar } from '@/drawer/DrawerExpandToolbar';
import { DRAWER_SHELL_CLASS } from '@/drawer/shellClasses';
import { isDrawerOpenWithClass } from '@/drawer/utils';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { countOrders } from '@/marketplace/common/api';

import {
  PENDING_CONSUMER_ORDERS_FILTER,
  PENDING_MEMBERSHIP_REVIEWS_FILTER,
  PENDING_PROVIDER_ORDERS_FILTER,
} from './confirmation-drawer/constants';
import { HeaderButtonBullet } from './HeaderButtonBullet';

const PendingConfirmationContainer = lazyComponent(() =>
  import('./confirmation-drawer/PendingConfirmationContainer').then(
    (module) => ({ default: module.PendingConfirmationContainer }),
  ),
);

export const ConfirmationDrawerToggle: React.FC = () => {
  const { openDrawer, closeDrawer } = useDrawer();
  const isOpen = useIsDrawerOpenWith(DRAWER_SHELL_CLASS.confirmation);

  const showConsumerOrders = !isFeatureVisible(
    MarketplaceFeatures.conceal_pending_consumer_orders,
  );
  const showProviderOrders = !isFeatureVisible(
    MarketplaceFeatures.conceal_pending_provider_orders,
  );

  const { data: counters } = useQuery({
    queryKey: ['ConfirmationDrawerToggle'],

    queryFn: async () => {
      const pendingOrdersCount = showConsumerOrders
        ? await countOrders(PENDING_CONSUMER_ORDERS_FILTER)
        : 0;
      const pendingProvidersCount = showProviderOrders
        ? await countOrders(PENDING_PROVIDER_ORDERS_FILTER)
        : 0;
      const pendingProjectUpdatesCount =
        showConsumerOrders || showProviderOrders
          ? await marketplaceProjectUpdateRequestsCount({
              query: { state: ['pending'] },
            }).then(fetchResultCount)
          : 0;
      const pendingMembershipReviewsCount =
        await projectPermissionsReviewsCount({
          query: PENDING_MEMBERSHIP_REVIEWS_FILTER,
        }).then(fetchResultCount);
      return {
        pendingOrdersCount,
        pendingProvidersCount,
        pendingProjectUpdatesCount,
        pendingMembershipReviewsCount,
      };
    },
  });

  // Reviews reach people who cannot see orders too.
  if (
    !showConsumerOrders &&
    !showProviderOrders &&
    !counters?.pendingMembershipReviewsCount
  ) {
    return null;
  }

  const showBullet = Boolean(
    counters?.pendingOrdersCount ||
    counters?.pendingProvidersCount ||
    counters?.pendingProjectUpdatesCount ||
    counters?.pendingMembershipReviewsCount,
  );

  const handleOpenDrawer = () => {
    if (isDrawerOpenWithClass(DRAWER_SHELL_CLASS.confirmation)) {
      closeDrawer();
      return;
    }
    openDrawer(PendingConfirmationContainer, {
      title: translate('Pending confirmations'),
      toolbar: DrawerExpandToolbar,
      shellClass: DRAWER_SHELL_CLASS.confirmation,
      ...counters,
    });
  };

  return (
    <div className="flex items-center ms-[0.25rem]">
      <IconButton
        id="pending-confirmations-toggle"
        label={translate('Pending tasks')}
        onClick={handleOpenDrawer}
        aria-expanded={isOpen}
        // Clickable through the open dialog's body pointer lock: it closes
        // or switches a floating drawer.
        className="pointer-events-auto"
        data-drawer-toggle
        icon={<ListChecksIcon weight="bold" />}
        indicator={showBullet && <HeaderButtonBullet />}
      />
    </div>
  );
};
