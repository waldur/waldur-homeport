import { useQueries, useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  ChartSpec,
  marketplaceOrdersList,
  marketplaceOrdersRetrieve,
  marketplacePublicOfferingsList,
  marketplacePublicOfferingsRetrieve,
  marketplaceResourceApiKeysList,
  marketplaceResourcesList,
  Project,
  projectsList,
  projectsListUsersList,
  Resource,
  usersMeRetrieve,
} from 'waldur-js-client';
import { client } from 'waldur-js-client/client.gen';

import {
  isInferenceService,
  isTransitionalKey,
  servesInference,
} from './services';
import { InferenceSettings, useInferenceSettings } from './settings';

/** Every query of this app starts with this key; a mutation refetches them. */
export const QUERY_KEY = 'ai-inference';

/** States in which a service exists for the project, or is on its way. */
const LIVE_STATES: Resource['state'][] = [
  'Creating',
  'OK',
  'Updating',
  'Erred',
];

/** How often the services are read again while one is being set up. */
const SERVICE_POLL_MS = 4_000;

/** How often the key list is read again while a key is changing. */
const KEY_POLL_MS = 5_000;

export const useProjects = () =>
  useQuery({
    queryKey: [QUERY_KEY, 'projects'],
    queryFn: () =>
      getAllPages((page) =>
        projectsList({
          query: { page, page_size: MAX_PAGE_SIZE, o: ['name'] },
        }),
      ),
  });

export const useMe = () =>
  useQuery({
    queryKey: [QUERY_KEY, 'me'],
    queryFn: () => usersMeRetrieve().then((response) => response.data),
    staleTime: Infinity,
  });

/**
 * The project's inference services: its resources of the app's offering
 * types and offerings whose offering has one of the app's plugin options
 * on. No filter names those options, so the resources are read and
 * filtered here. One request per offering type: the API filters by one.
 */
const fetchServices = async (
  projectUuid: string,
  settings: InferenceSettings,
) => {
  const lists = await Promise.all(
    settings.offeringTypes.map((offeringType) =>
      getAllPages((page) =>
        marketplaceResourcesList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            project_uuid: projectUuid,
            offering_type: offeringType,
            ...(settings.offerings.length
              ? { offering_uuid: settings.offerings }
              : {}),
            state: LIVE_STATES,
            o: ['name'],
          },
        }),
      ),
    ),
  );
  return lists
    .flat()
    .filter((resource) => isInferenceService(resource, settings.pluginOptions))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
};

export const useServices = (projectUuid?: string) => {
  const settings = useInferenceSettings();
  return useQuery({
    queryKey: [QUERY_KEY, 'services', projectUuid, settings],
    enabled: !!projectUuid,
    queryFn: () => fetchServices(projectUuid, settings),
    // A service on its way: follow it from approval to Active.
    refetchInterval: (query) =>
      query.state.data?.some((resource) => resource.state === 'Creating')
        ? SERVICE_POLL_MS
        : false,
  });
};

/** The inference offerings a project can add, by name. */
export const useInferenceOfferings = () => {
  const settings = useInferenceSettings();
  return useQuery({
    queryKey: [QUERY_KEY, 'inference-offerings', settings],
    queryFn: async () => {
      const offerings = await getAllPages((page) =>
        marketplacePublicOfferingsList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            type: settings.offeringTypes,
            ...(settings.offerings.length
              ? { uuid_list: settings.offerings.join(',') }
              : {}),
            state: ['Active'],
            o: ['name'],
          },
        }),
      );
      return offerings.filter((offering) =>
        servesInference(offering.plugin_options, settings.pluginOptions),
      );
    },
    enabled: settings.offeringTypes.length > 0,
    staleTime: 5 * 60_000,
  });
};

// What the user may do: the shell reads it once for every app.
export { useGrants } from 'waldur-shell';

/** The project's members, to assign a key to. */
export const useProjectUsers = (project: Project, enabled: boolean) =>
  useQuery({
    queryKey: [QUERY_KEY, 'project-users', project.uuid],
    enabled,
    queryFn: () =>
      getAllPages((page) =>
        projectsListUsersList({
          path: { uuid: project.uuid },
          query: { page, page_size: MAX_PAGE_SIZE },
        }),
      ),
    staleTime: 60_000,
  });

/**
 * The offerings behind the services, for the models they list and their
 * endpoints. One request per offering; a project has a handful.
 */
export const useOfferings = (offeringUuids: string[]) =>
  useQueries({
    queries: offeringUuids.map((uuid) => ({
      queryKey: [QUERY_KEY, 'offering', uuid],
      queryFn: () =>
        marketplacePublicOfferingsRetrieve({ path: { uuid } }).then(
          (response) => response.data,
        ),
      staleTime: 5 * 60_000,
    })),
    combine: (results) => ({
      byUuid: new Map(
        results
          .map((result) => result.data)
          .filter(Boolean)
          .map((offering) => [offering.uuid, offering]),
      ),
      isLoading: results.some((result) => result.isLoading),
    }),
  });

/**
 * The project's API keys. Deleted ones are left out by the API. Read again
 * every few seconds while one is being created, changed or deleted.
 */
export const useProjectKeys = (projectUuid?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'keys', projectUuid],
    enabled: !!projectUuid,
    queryFn: () =>
      getAllPages((page) =>
        marketplaceResourceApiKeysList({
          query: { page, page_size: MAX_PAGE_SIZE, project_uuid: projectUuid },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.some(isTransitionalKey) ? KEY_POLL_MS : false,
  });

/**
 * Whether the user may approve this service's order: the backend's own
 * answer (can_approve_as_consumer), which weighs roles, the offering and
 * approval rules, rather than a guess from role names.
 */
export const useCanApproveOrder = (resourceUuid: string, enabled: boolean) =>
  useQuery({
    queryKey: [QUERY_KEY, 'can-approve', resourceUuid],
    enabled,
    queryFn: async () => {
      const { data } = await marketplaceOrdersList({
        query: {
          can_approve_as_consumer: true,
          resource_uuid: resourceUuid,
          page_size: 1,
        },
      });
      return (data ?? []).length > 0;
    },
  });

/**
 * Whether the user can reach the order at all. A project member has no
 * ORDER.LIST, so cannot see, nor withdraw, an order they placed.
 */
export const useCanSeeOrder = (orderUuid: string, enabled: boolean) =>
  useQuery({
    queryKey: [QUERY_KEY, 'can-see-order', orderUuid],
    enabled,
    queryFn: async () => {
      try {
        await marketplaceOrdersRetrieve({ path: { uuid: orderUuid } });
        return true;
      } catch {
        return false;
      }
    },
    retry: false,
  });

/**
 * What the keys spent over time, with charts (the API keys' insights
 * action). Not in the generated SDK yet, so it goes through the SDK's
 * configured client directly.
 */
export interface KeyInsights {
  days: number;
  spent_this_month: string;
  daily_pace: string;
  forecast_this_month: string;
  /** The service's own month limit as money; with one service only. */
  month_limit: string | null;
  /** When that limit is reached at the recent pace, if this month. */
  runs_out: string | null;
  active_keys: number;
  paused_keys: number;
  charts: ChartSpec[];
}

export const useKeyInsights = (scope: {
  projectUuid: string;
  resourceUuid?: string;
  userUuid?: string;
  days: number;
}) =>
  useQuery({
    queryKey: [QUERY_KEY, 'insights', scope],
    queryFn: async () => {
      const { data } = await client.get<{ 200: KeyInsights }, unknown, true>({
        url: '/api/marketplace-resource-api-keys/insights/',
        query: {
          project_uuid: scope.projectUuid,
          resource_uuid: scope.resourceUuid,
          user_uuid: scope.userUuid,
          days: scope.days,
        },
        throwOnError: true,
      });
      return data;
    },
    // Usage comes in every few hours; a minute is fresh enough.
    staleTime: 60_000,
  });
