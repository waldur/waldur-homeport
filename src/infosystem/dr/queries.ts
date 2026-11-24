import { useQuery } from '@tanstack/react-query';
import {
  Infosystem,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemsDrPolicyRetrieve,
} from 'waldur-js-client';

import { DR_QUERY_KEY } from './labels';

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
