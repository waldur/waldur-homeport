import { ReauthenticationCancelled } from 'waldur-shell';

import { isDemoResetError } from '@/administration/demo-presets/resetState';

/**
 * The app's retry rule for queries, with a configurable limit: a 4xx
 * (403/404/400/...) is deterministic, so retrying it only repeats the failure
 * and any error toast or redirect; transient and server errors are retried up
 * to `limit` times. A request the user declined to confirm ("Confirm it's
 * you", cancelled) is not retried either: retrying would ask them again.
 */
export const retryServerErrors =
  (limit = 3) =>
  (failureCount: number, error: any) => {
    // The API is paused while a demo preset loads; the reset overlay polls
    // the load's status instead.
    if (isDemoResetError(error)) {
      return false;
    }
    if (error instanceof ReauthenticationCancelled) {
      return false;
    }
    const status = error?.response?.status ?? error?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return false;
    }
    return failureCount < limit;
  };

/**
 * Query meta for a query that renders its own error state: the global error
 * handler then leaves the page alone instead of redirecting to an error page.
 */
export const OWN_ERROR_STATE = { skipGlobalErrorRedirect: true } as const;
