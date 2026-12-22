import { useCallback } from 'react';
import { customersUsersList } from 'waldur-js-client';

import { AsyncSelectLoader, createLoadOptions } from '@/form/select';
import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';

import { usersAutocomplete } from './utils';

const customerUsersAutocomplete = (customerUuid: string) =>
  createLoadOptions(
    customersUsersList,
    'user_keyword',
    { o: ['concatenated_name'] },
    { customer_uuid: customerUuid },
  );

interface TieredUsersLoaderOptions {
  /** The requester holds a role on the organization, so may pick any of its users. */
  canSeeCustomerUsers: boolean;
  customerUuid: string;
  /**
   * Candidates for everyone else, typically the project team. Without it the
   * organization's users are offered instead. Keep its identity stable.
   */
  fallbackLoader?: AsyncSelectLoader;
}

/**
 * Candidate users for an "add an existing user" picker, in three tiers:
 * staff who turn on `showAllUsers` search every user; organization roles see
 * the organization's users; everyone else gets `fallbackLoader`.
 */
export const useTieredUsersLoader = ({
  canSeeCustomerUsers,
  customerUuid,
  fallbackLoader,
}: TieredUsersLoaderOptions) => {
  const { showErrorResponse } = useNotify();
  return useCallback(
    async (query: string, prevOptions, page, showAllUsers: boolean) => {
      try {
        if (showAllUsers) {
          return await usersAutocomplete(query, prevOptions, page);
        }
        if (canSeeCustomerUsers || !fallbackLoader) {
          return await customerUsersAutocomplete(customerUuid)(
            query,
            prevOptions,
            page,
          );
        }
        return await fallbackLoader(query, prevOptions, page);
      } catch (error) {
        showErrorResponse(error, translate('Unable to load users.'));
        return {
          options: [],
          hasMore: false,
          additional: { page: 1 },
        };
      }
    },
    [canSeeCustomerUsers, customerUuid, fallbackLoader],
  );
};
