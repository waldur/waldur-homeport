import { OfferingUser } from 'waldur-js-client';

type AttentionItem = Pick<
  OfferingUser,
  | 'uuid'
  | 'state'
  | 'runtime_state'
  | 'service_provider_comment'
  | 'service_provider_comment_url'
>;

/** A short, stable hash, so the comment text itself is not kept in storage. */
const hashString = (value: string): string => {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
};

/**
 * What the user saw when they dismissed the bar. Any new account, state change
 * or edited comment gives a different signature, and the bar comes back.
 */
export const getAttentionSignature = (users: AttentionItem[]): string =>
  users
    .map(
      (user) =>
        `${user.uuid}:${hashString(
          [
            user.state,
            user.runtime_state,
            user.service_provider_comment,
            user.service_provider_comment_url,
          ]
            .map((part) => part ?? '')
            .join('\u0000'),
        )}`,
    )
    .sort()
    .join(',');

const storageKey = (userUuid: string) =>
  `waldur/offering-users-warning-bar-dismissed/${userUuid}`;

/**
 * Storage can be unavailable (private windows, blocked site data); the bar
 * then simply cannot be dismissed across reloads.
 */
export const readDismissedSignature = (userUuid: string): string | null => {
  try {
    return localStorage.getItem(storageKey(userUuid));
  } catch {
    return null;
  }
};

export const writeDismissedSignature = (
  userUuid: string,
  signature: string,
): void => {
  try {
    localStorage.setItem(storageKey(userUuid), signature);
  } catch {
    // See readDismissedSignature.
  }
};
