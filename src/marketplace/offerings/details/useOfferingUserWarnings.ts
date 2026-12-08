import { useQuery } from '@tanstack/react-query';
import {
  marketplaceProviderOfferingsOfferingUserWarningsRetrieve,
  OfferingUserWarnings,
} from 'waldur-js-client';

import { SHORT_STALE_TIME } from '@/core/constants';

export const offeringUserWarningsQueryKey = (offeringUuid: string) => [
  'offering-user-warnings',
  offeringUuid,
];

/**
 * What the offering's service provider should know about its accounts.
 *
 * Shared by the Users tab and the offering-wide setup bar through one query
 * key, so both read one request. Only staff, support and the offering's
 * provider may load it: anyone else gets a 403, which leaves `data` empty
 * and the warnings hidden, so it is not retried.
 */
export const useOfferingUserWarnings = (
  offeringUuid?: string,
  enabled = true,
) =>
  useQuery<OfferingUserWarnings>({
    queryKey: offeringUserWarningsQueryKey(offeringUuid),
    queryFn: () =>
      marketplaceProviderOfferingsOfferingUserWarningsRetrieve({
        path: { uuid: offeringUuid },
      }).then((response) => response.data),
    enabled: enabled && Boolean(offeringUuid),
    staleTime: SHORT_STALE_TIME,
    retry: false,
  });

/** Members who should hold an account and do not. One only waiting to
 * accept the terms of service is not the provider's to fix. */
export const countMissing = (data?: OfferingUserWarnings) =>
  (data?.missing_accounts || []).filter((row) => row.kind === 'missing').length;
