import { useQuery } from '@tanstack/react-query';
import { marketplaceProviderOfferingsLintRetrieve } from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';

export const useOfferingLint = (offeringUuid: string) =>
  useQuery({
    queryKey: ['OfferingLint', offeringUuid],
    queryFn: () =>
      marketplaceProviderOfferingsLintRetrieve({
        path: { uuid: offeringUuid },
      }).then((response) => response.data),
    enabled: Boolean(offeringUuid),
    staleTime: STALE_TIME,
  });
