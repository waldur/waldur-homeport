import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  marketplaceOrdersList,
  marketplacePublicOfferingsRetrieve,
  MyTask,
  OfferingDemand,
  OrderDetails,
  OrderState,
  OfferingTeamSlot,
  ProviderRequestedOffering,
  proposalMyTasksList,
  proposalMyTasksSummaryRetrieve,
  proposalOfferingDemandList,
  proposalRequestedOfferingsList,
  proposalRequestedOfferingsTeamSlotsList,
  RequestedOfferingStates,
} from 'waldur-js-client';

/**
 * One query per provider endpoint. `providerUuid` undefined means every
 * provider the user works for: the endpoints scope to the user's roles
 * themselves, so no filter is the same as "all mine".
 *
 * These lists are fetched whole (every page): the inbox and the sidebar
 * count them and preview their first rows, and the team slots and demand
 * endpoints are not paginated. The full lists on the Call invitations,
 * Awards to provision, Proposals and Technical assessments pages fetch their
 * own pages instead (`useTable` with `createFetcher`).
 */
const KEY = 'provider-calls';

const withProvider = (providerUuid?: string) =>
  providerUuid ? { provider_uuid: providerUuid } : {};

export const useTaskSummary = (providerUuid?: string) =>
  useQuery({
    queryKey: [KEY, 'task-summary', providerUuid],
    queryFn: async () =>
      (
        await proposalMyTasksSummaryRetrieve({
          query: withProvider(providerUuid),
        })
      ).data,
  });

export const useTasks = (providerUuid?: string) =>
  useQuery<MyTask[]>({
    queryKey: [KEY, 'tasks', providerUuid],
    queryFn: () =>
      getAllPages((page) =>
        proposalMyTasksList({
          query: {
            ...withProvider(providerUuid),
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/**
 * Waiting work of one provider. Without one the endpoint would list every
 * call the user can see, staff and support included, which is no one's work.
 */
export const useRequestedOfferings = (
  providerUuid?: string,
  state?: RequestedOfferingStates[],
) =>
  useQuery<ProviderRequestedOffering[]>({
    queryKey: [KEY, 'requested-offerings', providerUuid, state],
    enabled: Boolean(providerUuid),
    queryFn: () =>
      getAllPages((page) =>
        proposalRequestedOfferingsList({
          query: {
            ...withProvider(providerUuid),
            ...(state ? { state } : {}),
            o: ['-created'],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/** Not paginated: the action returns every open slot, soonest due first. */
export const useTeamSlots = (providerUuid?: string) =>
  useQuery<OfferingTeamSlot[]>({
    queryKey: [KEY, 'team-slots', providerUuid],
    queryFn: async () =>
      (
        await proposalRequestedOfferingsTeamSlotsList({
          query: withProvider(providerUuid),
        })
      ).data ?? [],
  });

/** Not paginated: one row per offering × call × round × state group. */
export const useOfferingDemand = (providerUuid?: string) =>
  useQuery<OfferingDemand[]>({
    queryKey: [KEY, 'demand', providerUuid],
    queryFn: async () =>
      (
        await proposalOfferingDemandList({
          query: withProvider(providerUuid),
        })
      ).data ?? [],
  });

export const PROVIDER_CALLS_QUERY_KEY = KEY;

/**
 * An offering's components, to name an order's amounts and give their units.
 * They seldom change, and every order on the offering shares one fetch.
 */
export const useOfferingComponents = (offeringUuid: string | undefined) =>
  useQuery({
    // Not under KEY: an offering's components do not change when an award
    // is approved, which invalidates everything under KEY.
    queryKey: ['offering-components', offeringUuid],
    enabled: Boolean(offeringUuid),
    queryFn: async () =>
      (
        await marketplacePublicOfferingsRetrieve({
          path: { uuid: offeringUuid },
          query: { field: ['components'] },
        })
      ).data.components,
    staleTime: 5 * 60 * 1000,
  });

/**
 * The orders that awards placed on the provider's offerings. An award is
 * provisioned as an ordinary marketplace order, which the provider approves
 * or rejects in its order queue like any other: that is its last say on
 * whether it can deliver what the call granted.
 */
export const useAwardOrders = (
  providerUuid: string | undefined,
  state: OrderState[],
) =>
  useQuery<OrderDetails[]>({
    queryKey: [KEY, 'award-orders', providerUuid, state],
    enabled: Boolean(providerUuid),
    queryFn: () =>
      getAllPages((page) =>
        marketplaceOrdersList({
          query: {
            provider_uuid: providerUuid,
            from_award: true,
            state,
            type: ['Create'],
            o: ['-created'],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });
