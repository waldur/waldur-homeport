import {
  marketplaceOfferingUsagePoliciesList,
  marketplaceSlurmPeriodicUsagePoliciesList,
} from 'waldur-js-client';

import { MAX_PAGE_SIZE } from '@/core/api';
import {
  createClientPaginatedFetcher,
  createFetcher,
  fetchAll,
} from '@/table/api';
import { TableRequest } from '@/table/types';

const fetchUsagePolicies = createFetcher(marketplaceOfferingUsagePoliciesList);
const fetchSlurmPolicies = createFetcher(
  marketplaceSlurmPeriodicUsagePoliciesList,
);

/**
 * The offering's usage policies without its SLURM ones, which have a tab of
 * their own. The usage policy endpoint returns both and marks neither, so the
 * SLURM policies are listed too and left out by UUID. That needs every row,
 * and the result is paged here.
 */
export const fetchGeneralUsagePolicies = async (request: TableRequest) => {
  const all: TableRequest = {
    tableKey: request.tableKey,
    currentPage: 1,
    pageSize: MAX_PAGE_SIZE,
    filter: { scope_uuid: request.filter?.scope_uuid },
    options: request.options,
  };
  const [policies, slurmPolicies] = await Promise.all([
    fetchAll(fetchUsagePolicies, { ...all }),
    fetchAll(fetchSlurmPolicies, { ...all }),
  ]);
  const slurmUuids = new Set(slurmPolicies.map((policy) => policy.uuid));
  return createClientPaginatedFetcher(
    policies.filter((policy) => !slurmUuids.has(policy.uuid)),
  )(request);
};
