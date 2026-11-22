import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Estimate, infosystemsEstimate } from 'waldur-js-client';

import { useDebouncedValue } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { getErrorStatus } from '@/error/utils';

import { BOUND_RESOURCES_QUERY_KEY } from '../hooks';
import { getEstimateErrorMessages, getEstimateRefusal } from '../utils';

import {
  buildChanges,
  ChangeOwner,
  getMonthOptions,
  Scenario,
} from './scenario';

/** How long the scenario has to stay unchanged before it is priced. */
export const RECALCULATE_DELAY = 500;

interface ShownEstimate {
  estimate: Estimate;
  owners: ChangeOwner[];
}

export interface ScenarioError {
  messages: string[];
  /** The resource or addition the refused change came from, if one is. */
  owner?: string;
}

/**
 * Prices the scenario a moment after it last changed, and keeps the last
 * answer on screen while the next one is computed or when it is refused.
 */
export const useScenarioEstimate = (
  infosystemUuid: string,
  scenario: Scenario,
  month: string,
  project: string | null | undefined,
) => {
  const [shown, setShown] = useState<ShownEstimate>();
  const debounced = useDebouncedValue(scenario, RECALCULATE_DELAY);
  const resources = shown?.estimate.resources;
  // An addition goes to the infosystem's project, or, for one that spans the
  // organization, to the project of its first resource unless one is picked.
  const defaultProject =
    project ||
    resources?.find((entry) => entry.project_uuid)?.project_uuid ||
    undefined;
  const { body, owners } = useMemo(() => {
    const built = buildChanges(debounced, resources || [], defaultProject);
    return {
      body: JSON.stringify({ changes: built.changes, month }),
      owners: built.owners,
    };
  }, [debounced, resources, defaultProject, month]);

  const query = useQuery({
    // Under the bound resources' key: re-evaluating the bindings refreshes it.
    queryKey: [BOUND_RESOURCES_QUERY_KEY, 'estimate', infosystemUuid, body],
    queryFn: ({ signal }) =>
      infosystemsEstimate({
        path: { uuid: infosystemUuid },
        body: JSON.parse(body),
        signal,
        // The rows the changes came from travel with the answer, so that an
        // addition's entry is found by its change even after more edits.
      }).then((response) => ({ estimate: response.data, owners })),
    placeholderData: keepPreviousData,
    // A refusal or an invalid scenario does not change on retry.
    retry: (failureCount, error) =>
      (getErrorStatus(error) ?? 500) >= 500 && failureCount < 2,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (query.data) setShown(query.data);
  }, [query.data]);

  const refusal = getEstimateRefusal(query.error);
  let error: ScenarioError | undefined;
  if (query.isError && !refusal) {
    const errorBody = getErrorBody(query.error) as
      Record<string, unknown> | undefined;
    const index = Number(errorBody?.change_index);
    error = {
      messages: getEstimateErrorMessages(errorBody),
      owner: Number.isInteger(index) ? owners[index] : undefined,
    };
  }

  const additionEntries = useMemo(() => {
    const result: Record<string, Estimate['resources'][number]> = {};
    shown?.estimate.resources.forEach((entry) => {
      if (entry.change_index === null) return;
      const owner = shown.owners[entry.change_index];
      if (owner) result[owner] = entry;
    });
    return result;
  }, [shown]);

  return {
    estimate: shown?.estimate,
    defaultProject,
    additionEntries,
    isLoading: !shown && query.isPending,
    isRecalculating: debounced !== scenario || query.isFetching,
    refusal,
    error,
    refetch: query.refetch,
  };
};

export const useMonthOptions = () => useMemo(() => getMonthOptions(), []);
