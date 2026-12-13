import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { FC, useEffect, useRef } from 'react';
import type { OfferingLevelWarningCodeEnum } from 'waldur-js-client';

import { ANNOUNCEMENT_ICON } from '@/administration/utils';
import { translate } from '@/i18n';
import {
  OFFERING_WARNINGS,
  SETUP_WARNING_CODES,
} from '@/marketplace/service-providers/offering-users/warnings';
import { AnnouncementBar } from '@/navigation/header/announcements/AnnouncementBar';
import { LayoutSlot } from '@/navigation/slots';

import {
  offeringUserWarningsQueryKey,
  useOfferingUserWarnings,
} from './useOfferingUserWarnings';

interface OfferingSetupWarningsProps {
  offering: { uuid: string; customer_uuid: string };
  /** On the administration variant of the offering page. */
  isAdmin: boolean;
}

/**
 * Offering-level problems with how accounts are set up, shown above every tab
 * of the offering page: a provider who never opens the Users tab still sees
 * that no account can be created. Renders nothing for anyone who may not load
 * the offering's account warnings.
 */
export const OfferingSetupWarnings: FC<OfferingSetupWarningsProps> = ({
  offering,
  isAdmin,
}) => {
  const router = useRouter();
  const { data } = useOfferingUserWarnings(offering.uuid);
  // The page loads the offering again after every edit; a change to its
  // settings (say, turning account creation on) changes these warnings too.
  const queryClient = useQueryClient();
  const loadedOffering = useRef(offering);
  useEffect(() => {
    if (loadedOffering.current === offering) {
      return;
    }
    loadedOffering.current = offering;
    queryClient.invalidateQueries({
      queryKey: offeringUserWarningsQueryKey(offering.uuid),
    });
  }, [offering, queryClient]);
  const warnings = (data?.offering_warnings || []).filter((warning) =>
    SETUP_WARNING_CODES.includes(warning.code),
  );
  if (!warnings.length) {
    return null;
  }
  const params = {
    offering_uuid: offering.uuid,
    uuid: offering.customer_uuid,
  };
  const actions: Record<
    OfferingLevelWarningCodeEnum,
    { label: string; go(): void } | undefined
  > = {
    usernames_disabled: {
      label: translate('Open user management'),
      go: () =>
        router.stateService.go(
          isAdmin
            ? 'admin-marketplace-offering-update'
            : 'marketplace-offering-update',
          // The edit page's tabs are its leaves: Integration → User management.
          { ...params, tab: 'user-management' },
        ),
    },
    agent_disconnected: {
      label: translate('Open dashboard'),
      go: () =>
        router.stateService.go(
          isAdmin
            ? 'admin-marketplace-offering-details'
            : 'marketplace-offering-details',
          { ...params, tab: 'dashboard' },
        ),
    },
    usernames_not_generated: undefined,
  };

  return (
    <LayoutSlot name="announcements">
      {warnings.map((warning) => {
        const description = OFFERING_WARNINGS[warning.code];
        const action = actions[warning.code];
        return (
          <AnnouncementBar
            key={warning.code}
            label={description?.label() ?? warning.code}
            hasColon
            description={description?.describe(warning.count) ?? ''}
            icon={ANNOUNCEMENT_ICON.warning.icon}
            variant={ANNOUNCEMENT_ICON.warning.variant}
            actionLabel={action?.label}
            onAction={action?.go}
            colored
          />
        );
      })}
    </LayoutSlot>
  );
};
