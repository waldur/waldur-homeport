import { useQuery } from '@tanstack/react-query';
import { marketplacePublicOfferingsList } from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { ENV } from '@/core/config';
import { MINUTE } from '@/core/constants';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { REMOTE_OFFERING_TYPE } from '@/marketplace-remote/constants';
import { PENDING_TOS_OFFERINGS_QUERY_KEY } from '@/user/constants';
import { useUser } from '@/workspace/hooks';

/**
 * Offerings the user cannot use until they accept the Terms of Service:
 * consent is enforced, the terms bind the user (an account, or a project role
 * with a live resource: user_uses_offering), and access waits on consent (the
 * provider creates accounts, or the offering is remote). Staff and support are
 * included: their accounts also wait on consent.
 */
export const usePendingTosOfferings = () => {
  const user = useUser();
  const enabled = Boolean(
    user?.uuid &&
    ENV.plugins.WALDUR_CORE.ENFORCE_USER_CONSENT_FOR_OFFERINGS &&
    // The page where the terms are accepted is behind this feature.
    isFeatureVisible(MarketplaceFeatures.display_user_tos),
  );

  return useQuery({
    queryKey: [...PENDING_TOS_OFFERINGS_QUERY_KEY, user?.uuid],
    queryFn: async () => {
      const offerings = await getAllPages((page) =>
        marketplacePublicOfferingsList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            has_active_terms_of_service: true,
            user_uses_offering: true,
            user_has_consent: false,
            field: ['uuid', 'name', 'type', 'plugin_options'],
          },
        }),
      );
      return offerings.filter(
        (offering) =>
          offering.type === REMOTE_OFFERING_TYPE ||
          offering.plugin_options?.service_provider_can_create_offering_user,
      );
    },
    enabled,
    staleTime: 2 * MINUTE,
  });
};
