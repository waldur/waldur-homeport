import { useQuery } from '@tanstack/react-query';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

const CALL_STALE_TIME = 60 * 1000;

/**
 * The public call; with a round, only the offerings and templates a proposal
 * of that round may request.
 */
export const usePublicCall = (
  callUuid: string,
  roundUuid?: string,
  enabled = true,
) =>
  useQuery({
    queryKey: roundUuid
      ? ['publicCall', callUuid, 'round', roundUuid]
      : ['publicCall', callUuid],
    queryFn: () =>
      proposalPublicCallsRetrieve({
        path: { uuid: callUuid },
        query: roundUuid ? { round_uuid: roundUuid } : undefined,
      }).then((response) => response.data),
    enabled,
    refetchOnWindowFocus: false,
    staleTime: CALL_STALE_TIME,
  });
