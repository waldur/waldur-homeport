import {
  marketplaceOfferingUsersList,
  OfferingUser,
  OfferingUserFieldEnum,
  OfferingUserState,
  RuntimeStateEnum,
} from 'waldur-js-client';

import { getAllPages } from '@/core/api';

const ATTENTION_REQUIRED_ACCOUNT_STATES: OfferingUserState[] = [
  'Pending account linking',
  'Pending additional validation',
];

const ATTENTION_REQUIRED_RUNTIME_STATES: RuntimeStateEnum[] = [
  'Pending account linking',
  'Pending additional validation',
];

/**
 * Accounts the user still holds. A comment left on an account that is being
 * or has been deleted is no longer something the user can act on.
 */
const LIVE_ACCOUNT_STATES: OfferingUserState[] = [
  'Requested',
  'Creating',
  'Pending account linking',
  'Pending additional validation',
  'OK',
  'Error creating',
];

/** Fields the attention rules read, whatever the caller asked for. */
const ATTENTION_FIELDS: OfferingUserFieldEnum[] = [
  'uuid',
  'state',
  'service_provider_comment',
];

type OfferingUsersListQuery = NonNullable<
  Parameters<typeof marketplaceOfferingUsersList>[0]
>['query'];

const PAGE_SIZE = 50;

export const mergeOfferingUsersByUuid = <T extends { uuid?: string }>(
  users: T[],
): T[] => {
  const byUuid = new Map<string, T>();
  users.forEach((user) => {
    if (user.uuid) {
      byUuid.set(user.uuid, user);
    }
  });
  return Array.from(byUuid.values());
};

export const hasServiceProviderComment = (
  offeringUser: Partial<Pick<OfferingUser, 'service_provider_comment'>>,
): boolean => Boolean(offeringUser.service_provider_comment?.trim());

/**
 * Whether a live account needs the user: it waits on them, or the service
 * provider left them a message.
 */
export const liveAccountRequiresAttention = (
  offeringUser: Partial<
    Pick<OfferingUser, 'state' | 'service_provider_comment'>
  >,
): boolean =>
  ATTENTION_REQUIRED_ACCOUNT_STATES.includes(
    offeringUser.state as OfferingUserState,
  ) || hasServiceProviderComment(offeringUser);

const fetchOfferingUsers = (
  query: Omit<OfferingUsersListQuery, 'page' | 'page_size'>,
  signal?: AbortSignal,
) =>
  getAllPages((page) =>
    marketplaceOfferingUsersList({
      query: {
        ...query,
        page,
        page_size: PAGE_SIZE,
      },
      signal,
    }),
  );

export const fetchAttentionRequiredOfferingUsers = async ({
  userUuid,
  field,
  signal,
}: {
  userUuid: string;
  field: OfferingUserFieldEnum[];
  signal?: AbortSignal;
}): Promise<OfferingUser[]> => {
  const fields = Array.from(new Set([...field, ...ATTENTION_FIELDS]));
  // The API cannot filter on "has a comment", so live accounts are fetched
  // and filtered here; a user holds few of them.
  const [liveAccounts, byRuntimeState] = await Promise.all([
    fetchOfferingUsers(
      {
        user_uuid: userUuid,
        field: fields,
        state: LIVE_ACCOUNT_STATES,
      },
      signal,
    ),
    fetchOfferingUsers(
      {
        user_uuid: userUuid,
        field: fields,
        runtime_state: ATTENTION_REQUIRED_RUNTIME_STATES,
      },
      signal,
    ),
  ]);

  return mergeOfferingUsersByUuid([
    ...liveAccounts.filter(liveAccountRequiresAttention),
    ...byRuntimeState,
  ]);
};
