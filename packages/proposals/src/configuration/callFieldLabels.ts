import { queryOptions, useQuery } from '@tanstack/react-query';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

import { publicCallKey } from '../facts/projectDuration';

const FIELD_CONFIG = ['proposal_field_config'] as const;

/** What a call asks for in Project details, and what it calls each field. */
export const callFieldConfigQuery = (callUuid?: string | null) =>
  queryOptions({
    queryKey: publicCallKey(callUuid ?? '', FIELD_CONFIG),
    queryFn: () =>
      proposalPublicCallsRetrieve({
        path: { uuid: callUuid ?? '' },
        query: { field: [...FIELD_CONFIG] },
      }).then((response) => response.data),
    enabled: Boolean(callUuid),
    refetchOnWindowFocus: false,
    // The default labels stand in for a call the viewer cannot read.
    meta: { handlesErrorStatuses: [404] },
  });

/**
 * The call's own labels, for a view that holds only the call's uuid; pass them
 * to getFieldLabel. Undefined until they load, or where the call is not the
 * viewer's to read: the default labels show.
 */
export const useCallFieldLabels = (callUuid?: string | null) =>
  useQuery(callFieldConfigQuery(callUuid)).data?.proposal_field_config?.labels;
