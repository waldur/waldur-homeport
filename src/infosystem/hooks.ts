import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  Binding,
  infosystemBindingsList,
  infosystemComponentsList,
  infosystemsEstimate,
  infosystemsRetrieve,
  marketplacePlanComponentsList,
  marketplacePublicOfferingsRetrieve,
  marketplaceResourcesRetrieve,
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
      infosystemsRetrieve({ path: { uuid } }).then((response) => response.data),
    enabled: Boolean(uuid),
  });

/**
 * May the user change the organization's infosystems: their details, their
 * components and bindings? Seeing an infosystem does not imply it: a project
 * member sees the infosystems of the project's organization.
 */
export const useCanManageInfosystems = (customerUuid: string | undefined) =>
  canWriteInfosystems(useUser(), customerUuid);

/** May the user delete the organization's infosystems? */
export const useCanDeleteInfosystems = (customerUuid: string | undefined) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.DELETE_INFOSYSTEM,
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

export const useResource = (resourceUuid: string | undefined) =>
  useQuery({
    queryKey: ['InfosystemResource', resourceUuid],
    queryFn: () =>
      marketplaceResourcesRetrieve({
        path: { uuid: resourceUuid },
        query: {
          field: [
            'uuid',
            'name',
            'limits',
            'offering_uuid',
            'offering_name',
            'plan_uuid',
            'plan_name',
          ],
        },
      }).then((response) => response.data),
    enabled: Boolean(resourceUuid),
    staleTime: STALE_TIME,
  });

export interface BoundResource {
  uuid: string;
  name: string;
  components: string[];
}

/** The resources live-bound to the infosystem, one entry per resource. */
export const useBoundResources = (infosystemUuid: string) => {
  const query = useQuery({
    queryKey: [BOUND_RESOURCES_QUERY_KEY, infosystemUuid],
    queryFn: () =>
      infosystemBindingsList({
        query: {
          infosystem_uuid: infosystemUuid,
          is_live: true,
          page_size: 200,
        },
      }).then((response) => response.data),
  });
  const resources = useMemo(() => {
    const byUuid = new Map<string, BoundResource>();
    (query.data || []).forEach((binding: Binding) => {
      if (!binding.resource_uuid) return;
      const entry = byUuid.get(binding.resource_uuid) || {
        uuid: binding.resource_uuid,
        name: binding.resource_name,
        components: [],
      };
      if (!entry.components.includes(binding.component_name)) {
        entry.components.push(binding.component_name);
      }
      byUuid.set(binding.resource_uuid, entry);
    });
    return [...byUuid.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [query.data]);
  return { ...query, resources };
};

export const usePlannedComponents = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['InfosystemPlannedComponents', infosystemUuid],
    queryFn: () =>
      infosystemComponentsList({
        query: {
          infosystem_uuid: infosystemUuid,
          kind: ['planned'],
          page_size: 200,
        },
        // The estimate refuses a component whose details the user may not see.
      }).then((response) =>
        response.data.filter((component) => !component.details_hidden),
      ),
  });

/**
 * The infosystem priced as it stands: an estimate with no changes. The
 * dashboard and the Plan tab share it; a refusal (403, with its reason)
 * means the user is shown no costs of this infosystem at all.
 */
export const useCurrentCost = (infosystemUuid: string) => {
  const query = useQuery({
    queryKey: [CURRENT_COST_QUERY_KEY, infosystemUuid],
    queryFn: () =>
      infosystemsEstimate({
        path: { uuid: infosystemUuid },
        body: { changes: [] },
      }).then((response) => response.data),
    // A refusal does not change on retry.
    retry: (failureCount, error) =>
      !getEstimateRefusal(error) && failureCount < 3,
  });
  return { ...query, refusal: getEstimateRefusal(query.error) };
};
