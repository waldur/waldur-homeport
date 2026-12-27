import { useQuery } from '@tanstack/react-query';
import { marketplaceResourcesOfferingForSubresourcesList } from 'waldur-js-client';

import { canOrderFromOffering } from '@/marketplace/canUseMarketplaceShopUi';
import { useUser } from '@/workspace/hooks';

/**
 * The offering that creates resources of the given type inside a resource, such
 * as the VM offering of an OpenStack tenant. `canOrder` is false for a user who
 * may not open its order form; nothing is requested then.
 */
export const useSubresourceOffering = (
  resource: { marketplace_resource_uuid?: string | null; state?: string },
  offeringType: string,
) => {
  const user = useUser();
  const resourceUuid = resource.marketplace_resource_uuid;
  // A tenant's sub-resource offerings are private to its project.
  const canOrder = canOrderFromOffering(user, { shared: false });

  const { data, isLoading } = useQuery({
    // The offerings appear once the tenant is created, so ask again when its
    // state changes.
    queryKey: ['subresource-offerings', resourceUuid, resource.state],
    queryFn: () =>
      marketplaceResourcesOfferingForSubresourcesList({
        path: { uuid: resourceUuid! },
      }).then((r) => r.data),
    enabled: canOrder && Boolean(resourceUuid),
  });

  return {
    canOrder,
    isLoading,
    offeringUuid: data?.find((offering) => offering.type === offeringType)
      ?.uuid,
  };
};
