import { useQuery } from '@tanstack/react-query';
import {
  infosystemsDiscover,
  infosystemsDiscoverComponents,
} from 'waldur-js-client';

import { OWN_ERROR_STATE } from '@/core/queryRetry';

/** Discovery for a new infosystem of an organization, or one of its projects. */
export const useNewInfosystemDiscovery = (
  customerUuid: string | undefined,
  projectUuid: string | undefined,
) =>
  useQuery({
    queryKey: ['InfosystemDiscover', customerUuid, projectUuid || null],
    queryFn: () =>
      infosystemsDiscover({
        body: { customer: customerUuid, project: projectUuid || null },
      }).then((response) => response.data),
    enabled: Boolean(customerUuid),
    meta: OWN_ERROR_STATE,
    retry: false,
  });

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
