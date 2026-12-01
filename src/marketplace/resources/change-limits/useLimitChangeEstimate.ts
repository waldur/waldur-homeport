import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { marketplaceResourcesEstimateLimitChange } from 'waldur-js-client';

import { FAST_STALE_TIME } from '@/core/constants';

/**
 * The backend's quote for changing a prepaid resource's limits outside a
 * renewal: what the invoice will charge (or credit) for the months left, with
 * the volume discount of the allocation, and the end date the change leaves.
 * The dialog shows these figures rather than computing its own, so they are
 * the ones billed.
 */
export const useLimitChangeEstimate = (
  resourceUuid: string,
  serializedLimits: Record<string, number>,
  enabled: boolean,
) =>
  useQuery({
    queryKey: [
      'LimitChangeEstimate',
      resourceUuid,
      JSON.stringify(serializedLimits),
    ],
    queryFn: () =>
      marketplaceResourcesEstimateLimitChange({
        path: { uuid: resourceUuid },
        body: { limits: serializedLimits },
      }).then((res) => res.data),
    enabled: enabled && Boolean(resourceUuid),
    staleTime: FAST_STALE_TIME,
    // Keep the last figures while the next limits are priced, rather than
    // flashing back to nothing on every keystroke.
    placeholderData: keepPreviousData,
  });
