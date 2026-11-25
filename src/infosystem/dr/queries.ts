import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  Infosystem,
  infosystemDrOperationsList,
  infosystemDrPackagesCount,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemsDrPolicyRetrieve,
} from 'waldur-js-client';

import { fetchResultCount, getAllPages, MAX_PAGE_SIZE } from '@/core/api';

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
      getAllPages((page) =>
        infosystemDrStoresList({
          query: {
            customer_uuid: customerUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/** The organization's restore targets. */
export const useDrProfiles = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'profiles', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrProfilesList({
          query: {
            customer_uuid: customerUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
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
    enabled: Boolean(infosystemUuid),
    refetchInterval: (query) =>
      query.state.data ? ACTIVE_POLL_INTERVAL : false,
  });

/**
 * Refreshes what an operation changes once it ends: the header (freshness,
 * last validation, package count) and the operations, validations and
 * packages tables, which would otherwise keep showing it as running.
 */
export const useRefreshWhenOperationEnds = (infosystemUuid: string) => {
  const queryClient = useQueryClient();
  const active = useActiveOperation(infosystemUuid).data;
  const previous = useRef(active);
  useEffect(() => {
    if (previous.current && active === false) {
      queryClient.invalidateQueries({ queryKey: [DR_QUERY_KEY] });
      for (const table of [
        'InfosystemDrOperations',
        'InfosystemDrValidations',
        'InfosystemDrPackages',
      ]) {
        queryClient.invalidateQueries({
          queryKey: ['table', `${table}-${infosystemUuid}`],
        });
      }
    }
    previous.current = active;
  }, [active, infosystemUuid, queryClient]);
};

export const usePackageCount = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'packages-count', infosystemUuid],
    queryFn: () =>
      infosystemDrPackagesCount({
        query: { infosystem_uuid: infosystemUuid },
      }).then(fetchResultCount),
  });
