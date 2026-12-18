import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  infosystemComponentsList,
  infosystemEnvironmentsEstimate,
  infosystemEnvironmentsRetrieve,
  marketplacePlanComponentsList,
  marketplacePublicOfferingsRetrieve,
  projectsList,
  projectsRetrieve,
} from 'waldur-js-client';

import { getEstimateRefusal } from './utils';

// Five minutes, the portal's STALE_TIME.
const STALE_TIME = 5 * 60 * 1000;

export const INFOSYSTEM_QUERY_KEY = 'Infosystem';
export const ANALYSIS_QUERY_KEY = 'InfosystemAnalysis';
export const BOUND_RESOURCES_QUERY_KEY = 'InfosystemBoundResources';
const CURRENT_COST_QUERY_KEY = 'InfosystemCurrentCost';

export const useInfosystem = (uuid: string) =>
  useQuery({
    queryKey: [INFOSYSTEM_QUERY_KEY, uuid],
    queryFn: () =>
      infosystemEnvironmentsRetrieve({ path: { uuid } }).then(
        (response) => response.data,
      ),
    enabled: Boolean(uuid),
  });

/** An offering's name and plans, as a consumer sees them. */
export const useOfferingPlans = (offeringUuid: string | undefined) =>
  useQuery({
    queryKey: ['InfosystemOfferingPlans', offeringUuid],
    queryFn: () =>
      marketplacePublicOfferingsRetrieve({
        path: { uuid: offeringUuid },
        query: { field: ['uuid', 'name', 'plans'] },
      }).then((response) => response.data),
    enabled: Boolean(offeringUuid),
    staleTime: STALE_TIME,
  });

/**
 * Which offering a plan belongs to, and its name. The plan endpoint is for
 * providers, so the public plan-components list answers it instead.
 */
export const usePlanInfo = (planUuid: string | undefined | null) =>
  useQuery({
    queryKey: ['InfosystemPlanInfo', planUuid],
    queryFn: () =>
      marketplacePlanComponentsList({
        query: { plan_uuid: planUuid, page_size: 1 },
      }).then((response) => {
        const item = response.data[0];
        return item
          ? {
              plan_name: item.plan_name,
              offering_uuid: item.offering_uuid,
              offering_name: item.offering_name,
            }
          : null;
      }),
    enabled: Boolean(planUuid),
    staleTime: STALE_TIME,
  });

export const useProjectName = (projectUuid: string | undefined | null) =>
  useQuery({
    queryKey: ['InfosystemProjectName', projectUuid],
    queryFn: () =>
      projectsRetrieve({
        path: { uuid: projectUuid },
        query: { field: ['uuid', 'name'] },
      }).then((response) => response.data.name),
    enabled: Boolean(projectUuid),
    staleTime: STALE_TIME,
  });

/**
 * The infosystem priced as it stands: an estimate with no changes. The
 * dashboard and the Plan tab share it; a refusal (403, with its reason)
 * means the user is shown no costs of this infosystem at all.
 */
export const useCurrentCost = (infosystemUuid: string, enabled = true) => {
  const query = useQuery({
    enabled,
    queryKey: [CURRENT_COST_QUERY_KEY, infosystemUuid],
    queryFn: () =>
      infosystemEnvironmentsEstimate({
        path: { uuid: infosystemUuid },
        body: { changes: [] },
      }).then((response) => response.data),
    // A refusal does not change on retry.
    retry: (failureCount, error) =>
      !getEstimateRefusal(error) && failureCount < 3,
  });
  return { ...query, refusal: getEstimateRefusal(query.error) };
};

/** Every component of an environment, planned ones included. */
export const useAllComponents = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['InfosystemPlanComponents', infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemComponentsList({
          query: {
            environment_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/** The organization's projects, for an addition to an infosystem that has
 * no project of its own. */
export const useCustomerProjects = (customerUuid: string, enabled: boolean) =>
  useQuery({
    queryKey: ['InfosystemCustomerProjects', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        projectsList({
          query: {
            customer: [customerUuid],
            field: ['uuid', 'name'],
            o: ['name'],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    enabled,
    staleTime: STALE_TIME,
  });
