import { useQuery } from '@tanstack/react-query';
import { infosystemsDiscoverComponents } from 'waldur-js-client';

import { OWN_ERROR_STATE } from '@/core/queryRetry';

/** Discovery for an existing infosystem, within its organization or project. */
export const useInfosystemDiscovery = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['InfosystemDiscoverComponents', infosystemUuid],
    queryFn: () =>
      infosystemsDiscoverComponents({ path: { uuid: infosystemUuid } }).then(
        (response) => response.data,
      ),
    meta: OWN_ERROR_STATE,
    retry: false,
    // A component added a moment ago must not be suggested again.
    gcTime: 0,
  });
