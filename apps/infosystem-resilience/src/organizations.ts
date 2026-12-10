import { useQuery } from '@tanstack/react-query';
import { Infosystem, infosystemsList } from 'waldur-js-client';
import type { ScopeSwitcherScope } from 'waldur-layout';

import { useRoute } from './router';
import { isInfosystemsVisible, useCurrentInfosystem } from './session';

const PAGE_SIZE = 100;

/** Every infosystem the user can see, page by page. */
const fetchInfosystems = async () => {
  const all: Infosystem[] = [];
  for (let page = 1; ; page += 1) {
    const response = await infosystemsList({
      query: { page, page_size: PAGE_SIZE },
    });
    all.push(...response.data);
    const count = Number(response.response.headers.get('x-result-count'));
    if (response.data.length < PAGE_SIZE || all.length >= count) {
      return all;
    }
  }
};

const useInfosystems = () =>
  useQuery({
    queryKey: ['infosystem-resilience', 'infosystems'],
    queryFn: fetchInfosystems,
    staleTime: 60_000,
    // Nothing asked while the infosystems are off for the user, or before
    // the session tells.
    enabled: isInfosystemsVisible(),
  });

/** The organizations that have infosystems, each once, by name. */
const organizationScopes = (
  infosystems: Infosystem[] = [],
): ScopeSwitcherScope[] => {
  const byId = new Map<string, ScopeSwitcherScope>();
  for (const infosystem of infosystems) {
    if (!byId.has(infosystem.customer)) {
      byId.set(infosystem.customer, {
        id: infosystem.customer,
        name: infosystem.customer_name || infosystem.customer,
      });
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * The organization the app shows: the one the URL names, the one the open
 * environment belongs to, or else the first that has infosystems.
 */
export const useSelectedOrganization = () => {
  const route = useRoute();
  const environment = useCurrentInfosystem();
  const infosystems = useInfosystems();
  const scopes = organizationScopes(infosystems.data);
  const id =
    route.customerUuid || environment.data?.customer || scopes[0]?.id || null;
  return {
    id,
    scopes,
    infosystems: (infosystems.data || []).filter(
      (infosystem) => infosystem.customer === id,
    ),
    query: infosystems,
  };
};
