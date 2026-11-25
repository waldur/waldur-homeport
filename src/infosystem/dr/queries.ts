import { useQuery } from '@tanstack/react-query';
import {
  Infosystem,
  infosystemDrOperationsList,
  infosystemDrPackagesCount,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemsDrPolicyRetrieve,
} from 'waldur-js-client';

import { fetchResultCount } from '@/core/api';

import { ACTIVE_STATES, DR_QUERY_KEY } from './labels';

/** How often an operation still going is asked about again. */
const ACTIVE_POLL_INTERVAL = 10000;

/** The infosystem's policy: defaults, without `created`, until one is saved. */
export const useDrPolicy = (infosystem: Infosystem) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'policy', infosystem.uuid],
    queryFn: () =>
      infosystemsDrPolicyRetrieve({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
  });

/** The organization's package stores. */
export const useDrStores = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'stores', customerUuid],
    queryFn: () =>
      infosystemDrStoresList({
        query: { customer_uuid: customerUuid, page_size: 100 },
      }).then((response) => response.data),
  });

/** The organization's restore targets. */
export const useDrProfiles = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'profiles', customerUuid],
    queryFn: () =>
      infosystemDrProfilesList({
        query: { customer_uuid: customerUuid, page_size: 100 },
      }).then((response) => response.data),
  });

/** Whether an operation of the infosystem is still going, followed. */
export const useActiveOperation = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'active', infosystemUuid],
    queryFn: () =>
      infosystemDrOperationsList({
        query: {
          infosystem_uuid: infosystemUuid,
          state: ACTIVE_STATES as any,
          page_size: 1,
        },
      }).then((response) => response.data.length > 0),
    refetchInterval: (query) =>
      query.state.data ? ACTIVE_POLL_INTERVAL : false,
  });

export const usePackageCount = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'packages-count', infosystemUuid],
    queryFn: () =>
      infosystemDrPackagesCount({
        query: { infosystem_uuid: infosystemUuid },
      }).then(fetchResultCount),
  });
