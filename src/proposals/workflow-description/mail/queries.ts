import { useQuery } from '@tanstack/react-query';
import { proposalProtectedCallsRetrieve } from 'waldur-js-client';

// Moved to waldur-proposals, which the Call designer app shares too.
export * from 'waldur-proposals/src/notifications/queries';

/** The call, shared with the call's edit page. */
export const useCallForMail = (callUuid: string) =>
  useQuery({
    queryKey: ['CallUpdateContainer', callUuid],
    queryFn: () =>
      proposalProtectedCallsRetrieve({ path: { uuid: callUuid } }).then(
        (response) => response.data,
      ),
    enabled: Boolean(callUuid),
    refetchOnWindowFocus: false,
  });
