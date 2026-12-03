import { Transition } from '@uirouter/react';
import { infosystemEnvironmentsRetrieve } from 'waldur-js-client';

import { queryClient } from '@/core/queryClient';
import { getCustomer } from '@/customer/utils';
import { getErrorStatus, goToErrorPage, goToNotFound } from '@/error/utils';
import store from '@/store/store';
import { setCurrentCustomer } from '@/workspace/actions';

import { INFOSYSTEM_QUERY_KEY } from './hooks';

/**
 * Loads the infosystem a workspace page is about, as `loadProject` does for
 * a project: the infosystem goes into the query cache its pages read, and
 * its organization becomes the current one, so the organization's roles
 * decide what the pages offer.
 */
export function loadInfosystem(transition: Transition) {
  const uuid = transition.params().infosystem_uuid;
  if (!uuid) {
    return goToNotFound();
  }
  async function loadData() {
    try {
      const infosystem = await queryClient.fetchQuery({
        queryKey: [INFOSYSTEM_QUERY_KEY, uuid],
        queryFn: () =>
          infosystemEnvironmentsRetrieve({ path: { uuid } }).then(
            (response) => response.data,
          ),
      });
      const customer = await getCustomer(infosystem.customer, [
        'url',
        'uuid',
        'name',
        'abbreviation',
        'display_name',
        'image',
        'is_service_provider',
      ]).catch((error) => {
        const status = getErrorStatus(error);
        if (status === 403 || status === 404) {
          return null;
        }
        throw error;
      });
      store.dispatch(setCurrentCustomer(customer));
    } catch (error) {
      // The organization of another page would otherwise stay current, and
      // its roles decide what this one offers.
      store.dispatch(setCurrentCustomer(null));
      goToErrorPage(error);
    }
  }
  return loadData();
}
