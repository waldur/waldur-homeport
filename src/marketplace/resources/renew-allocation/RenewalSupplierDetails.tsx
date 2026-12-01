import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  marketplaceResourcesOfferingRetrieve,
  Resource,
} from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { SupplierDetailsBlock } from '@/marketplace/common/SupplierDetailsBlock';

import { getMarketplaceResourceUuid } from '../actions/utils';

/**
 * The supplier's details for the renewal's purchase order. The resource does
 * not carry them, so they are read from its offering as consumers see it.
 */
export const RenewalSupplierDetails: FC<{ resource: Resource }> = ({
  resource,
}) => {
  const resourceUuid = getMarketplaceResourceUuid(resource);
  const { data } = useQuery({
    // The key the resource actions cache the offering under.
    queryKey: ['resource-offering', resourceUuid],
    queryFn: () =>
      marketplaceResourcesOfferingRetrieve({
        path: { uuid: resourceUuid },
      }).then((response) => response.data),
    enabled: Boolean(resourceUuid),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
  });
  return (
    <SupplierDetailsBlock details={data?.supplier_details} className="mt-5" />
  );
};
