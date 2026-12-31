import { useQuery } from '@tanstack/react-query';
import { fetchMyTasks } from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useCurrentUser } from 'waldur-shell';

import { isApplicantTask } from './links';

/** Every query of the app sits under this key: an action refetches them all. */
export const APPLICANT_WORKSPACE_QUERY_KEY = 'applicant-workspace';

/**
 * What waits for the user as an applicant: changes to submit, a step to
 * answer, an award to accept. Read again on every return, as the work itself
 * is done in the portal.
 */
export const useApplicantTasks = () => {
  const userUuid = useCurrentUser()?.uuid;
  return useQuery({
    queryKey: [APPLICANT_WORKSPACE_QUERY_KEY, 'tasks', userUuid],
    queryFn: async () => (await fetchMyTasks()).filter(isApplicantTask),
    enabled: Boolean(userUuid),
    refetchOnWindowFocus: 'always',
  });
};

/** The deployment's configuration: the project-name pattern, call-only. */
export const useDeploymentConfig = () =>
  useQuery({
    queryKey: [APPLICANT_WORKSPACE_QUERY_KEY, 'config'],
    queryFn: fetchRuntimeConfig,
    staleTime: Infinity,
  });
