import { useQuery } from '@tanstack/react-query';
import {
  fetchResultCount,
  getAllPages,
  Grants,
  holdsPermission,
  MAX_PAGE_SIZE,
} from 'waldur-api-client';
import {
  marketplaceServiceProvidersList,
  proposalRequestedOfferingsCount,
} from 'waldur-js-client';
import { useGrants } from 'waldur-shell';

import { ACCEPT_CALL_REQUEST, can } from './permissions';

export interface Provider {
  uuid: string;
  name: string;
  /**
   * Answers call requests for one of its offerings through a role on the
   * offering: the team that also assesses and provisions.
   */
  isTeam: boolean;
}

interface Candidate {
  uuid: string;
  name: string;
}

const byName = <T extends { name: string }>(items: T[]) =>
  items.sort((a, b) => a.name.localeCompare(b.name));

/** Whether this one role, on its own, lets its holder answer call requests. */
const grantAnswers = (
  grants: Grants,
  grant: Grants['permissions'][number],
  scopeType: string,
) =>
  holdsPermission({ ...grants, permissions: [grant] }, ACCEPT_CALL_REQUEST, [
    { type: scopeType, uuid: grant.scope_uuid },
  ]);

/**
 * Where the user's roles let them answer call requests, as the backend
 * decides it: a role on an offering or on the offering's organisation whose
 * permissions carry OFFERING.ACCEPT_CALL_REQUEST, whatever the role is
 * called. An evaluator's role on an offering carries no such permission, so
 * it names no provider.
 *
 * `team` are the organisations whose offerings the user answers for
 * directly. `organisations` are those answered for through a role on the
 * organisation itself, which any organisation can have: whether one provides
 * offerings to calls is for the caller to ask.
 */
export const getProviderRoles = (grants: Grants | undefined) => {
  const team = new Map<string, Provider>();
  const organisations = new Map<string, Candidate>();
  for (const grant of grants?.permissions ?? []) {
    if (
      grant.scope_type === 'offering' &&
      grant.customer_uuid &&
      grantAnswers(grants, grant, 'offering') &&
      !team.has(grant.customer_uuid)
    ) {
      team.set(grant.customer_uuid, {
        uuid: grant.customer_uuid,
        name: grant.customer_name || grant.customer_uuid,
        isTeam: true,
      });
    }
    if (
      grant.scope_type === 'customer' &&
      grant.scope_uuid &&
      grantAnswers(grants, grant, 'customer') &&
      !organisations.has(grant.scope_uuid)
    ) {
      organisations.set(grant.scope_uuid, {
        uuid: grant.scope_uuid,
        name: grant.scope_name || grant.scope_uuid,
      });
    }
  }
  return {
    team: [...team.values()],
    organisations: [...organisations.values()].filter(
      (organisation) => !team.has(organisation.uuid),
    ),
  };
};

/**
 * Of `organisations`, those with an offering some call has requested. One
 * count failing leaves that organisation out rather than failing the list.
 */
const inCalls = async (organisations: Candidate[]) => {
  const counts = await Promise.allSettled(
    organisations.map(async (organisation) =>
      fetchResultCount(
        (await proposalRequestedOfferingsCount({
          query: { provider_uuid: organisation.uuid },
        })) as never,
      ),
    ),
  );
  return organisations.filter((_, index) => {
    const count = counts[index];
    return count.status === 'fulfilled' && count.value > 0;
  });
};

/**
 * Every service provider, for staff and support: they answer for none of
 * them, but look into any. The provider list carries no sign of taking part
 * in calls, so it is all of them.
 */
const allServiceProviders = async (): Promise<Provider[]> => {
  const providers = await getAllPages((page) =>
    marketplaceServiceProvidersList({
      query: {
        field: ['customer_uuid', 'customer_name'],
        o: ['customer_name'],
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  );
  return providers
    .filter((provider) => provider.customer_uuid)
    .map((provider) => ({
      uuid: provider.customer_uuid,
      name: provider.customer_name || provider.customer_uuid,
      isTeam: false,
    }));
};

/**
 * Whether the user looks into every provider's part in calls: staff, who may
 * do anything; support, who read everything; and whoever holds a site-wide
 * role that answers call invitations, which the backend lets act on every
 * offering.
 */
const seesEveryProvider = (grants: Grants) =>
  Boolean(grants.isStaff || grants.isSupport) ||
  holdsPermission(grants, ACCEPT_CALL_REQUEST, [{ type: 'global' }]);

/**
 * Whether the user only reads `provider`'s part in calls: support, with no
 * role of their own that answers its invitations. The backend refuses
 * support's actions, so the desk offers none and says why.
 */
export const readsOnly = (
  grants: Grants | undefined,
  provider: Provider | undefined,
) =>
  Boolean(
    grants?.isSupport &&
    provider &&
    !provider.isTeam &&
    !can(grants, ACCEPT_CALL_REQUEST, { customerUuid: provider.uuid }),
  );

/**
 * The service providers the user can show, by name: every one for those who
 * look into all of them (`seesEveryProvider`), otherwise those whose part in
 * calls the user answers for. An organisation answered for through a role on
 * the organisation costs one count, and is kept only when a call has
 * requested one of its offerings. Whoever sees every provider still sees the
 * teams they are on as theirs.
 */
export const collectProviders = async (grants: Grants): Promise<Provider[]> => {
  const { team, organisations } = getProviderRoles(grants);
  if (seesEveryProvider(grants)) {
    const teamUuids = new Set(team.map((provider) => provider.uuid));
    return byName(
      (await allServiceProviders()).map((provider) => ({
        ...provider,
        isTeam: teamUuids.has(provider.uuid),
      })),
    );
  }
  const owned = await inCalls(organisations);
  return byName([
    ...team,
    ...owned.map((organisation) => ({ ...organisation, isTeam: false })),
  ]);
};

export const useProviders = () => {
  const grants = useGrants();
  const providers = useQuery({
    queryKey: ['provider-calls', 'providers', grants.data?.userUuid],
    queryFn: () => collectProviders(grants.data),
    enabled: Boolean(grants.data),
    staleTime: 5 * 60_000,
  });
  return {
    ...providers,
    isLoading: grants.isLoading || providers.isLoading,
    isError: grants.isError || providers.isError,
    refetch: () => (grants.isError ? grants.refetch() : providers.refetch()),
  };
};
