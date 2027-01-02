import { useMemo } from 'react';

import { useProposalResourceRows } from '../useProposalResourceRows';

import { compareAward, useAwardedResources } from './awardedResources';

/**
 * The award set against the request. `rows` is undefined until the award is
 * read, and for a viewer it is not shown to (see useAwardedResources).
 */
export const useAwardComparison = (
  proposalUuid: string,
  enabled: boolean,
  currency?: string,
) => {
  const awards = useAwardedResources(proposalUuid, enabled);
  const requests = useProposalResourceRows(proposalUuid);
  const rows = useMemo(
    () =>
      awards.data
        ? compareAward(requests.data ?? [], awards.data, currency)
        : undefined,
    [awards.data, requests.data, currency],
  );
  return { awards, requests, rows };
};

export type AwardComparison = ReturnType<typeof useAwardComparison>;
