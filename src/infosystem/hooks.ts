import { useQuery } from '@tanstack/react-query';
import {
  infosystemEnvironmentsEstimate,
  infosystemEnvironmentsRetrieve,
  marketplacePlanComponentsList,
  marketplacePublicOfferingsRetrieve,
  projectsRetrieve,
} from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { PermissionEnum } from '@/permissions/enums';
import { useUser } from '@/workspace/hooks';

import { canWriteInfosystems } from './permissions';
import { getEstimateRefusal } from './utils';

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

/**
 * May the user change the organization's infosystems, or the given one: its
 * details, its components and bindings? Seeing an infosystem does not imply
 * it: a project member sees the infosystems of the project's organization,
 * and a viewer in an infosystem's team sees that one.
 */
export const useCanManageInfosystems = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.UPDATE_INFOSYSTEM,
    infosystemUuid,
  );

/** May the user delete the organization's infosystems, or the given one? */
export const useCanDeleteInfosystems = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.DELETE_INFOSYSTEM,
    infosystemUuid,
  );

/** May the user start and abort the infosystem's DR operations? */
export const useCanRequestDr = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.REQUEST_DR_OPERATION,
    infosystemUuid,
  );

/** May the user create infosystems in the organization? */
export const useCanCreateInfosystems = (customerUuid: string | undefined) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.CREATE_INFOSYSTEM,
  );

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
