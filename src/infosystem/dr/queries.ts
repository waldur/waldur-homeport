import { useQuery } from '@tanstack/react-query';
import {
  customersUsersList,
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

/**
 * The organization's users, to name the agent user. A service account the
 * organization's team does not list stays unnamed.
 */
export const useOrganizationUsers = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'users', customerUuid],
    queryFn: () =>
      customersUsersList({
        path: { customer_uuid: customerUuid },
        query: { page_size: 200, field: ['uuid', 'full_name', 'username'] },
      }).then((response) => response.data),
  });
