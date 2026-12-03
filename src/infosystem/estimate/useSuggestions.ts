import { useQuery } from '@tanstack/react-query';
import {
  infosystemEnvironmentsCopyTargetsList,
  infosystemEnvironmentsSuggestionsList,
} from 'waldur-js-client';

import { getErrorStatus } from '@/error/utils';

import { isDisasterRecoveryVisible } from '../features';
import { BOUND_RESOURCES_QUERY_KEY } from '../hooks';

// A refusal or a missing resource does not change on retry.
const retry = (failureCount: number, error: unknown) =>
  (getErrorStatus(error) ?? 500) >= 500 && failureCount < 2;

/** What could change in the infosystem, priced for ``month``. */
export const useSuggestions = (infosystemUuid: string, month: string) =>
  useQuery({
    // Under the bound resources' key: re-evaluating the bindings refreshes it.
    queryKey: [BOUND_RESOURCES_QUERY_KEY, 'suggestions', infosystemUuid, month],
    queryFn: ({ signal }) =>
      infosystemEnvironmentsSuggestionsList({
        path: { uuid: infosystemUuid },
        query: { month },
        signal,
      }).then((response) => response.data),
    retry,
    staleTime: 60 * 1000,
  });

/** Where a copy of a resource of the infosystem could go. */
export const useCopyTargets = (
  infosystemUuid: string,
  resourceUuid: string | undefined,
) =>
  useQuery({
    queryKey: ['InfosystemCopyTargets', infosystemUuid, resourceUuid],
    queryFn: ({ signal }) =>
      infosystemEnvironmentsCopyTargetsList({
        path: { uuid: infosystemUuid },
        query: { resource: resourceUuid },
        signal,
      }).then((response) => response.data),
    enabled: Boolean(resourceUuid) && isDisasterRecoveryVisible(),
    retry,
    staleTime: 60 * 1000,
  });
