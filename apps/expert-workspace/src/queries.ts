import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  fetchMyConflictConfirmations,
  fetchMyOpenAssignmentBatches,
  fetchMyOpenPoolInvitations,
  fetchMyTasks,
  fetchMyUnsignedContracts,
  isOtherTask,
  isReportTask,
} from 'waldur-proposals';
import { useCurrentUser } from 'waldur-shell';

/** Every query of the app sits under this key: an action refetches them all. */
export const EXPERT_WORKSPACE_QUERY_KEY = 'expert-workspace';

/**
 * The expert answers in this app and comes back from the portal, where the
 * proposal and the report forms still are: read again on every return.
 */
const REFRESH_ON_RETURN = { refetchOnWindowFocus: 'always' } as const;

const useExpertQuery = <T>(
  name: string,
  userUuid: string | undefined,
  queryFn: (userUuid: string) => Promise<T>,
) =>
  useQuery({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, name, userUuid],
    queryFn: () => queryFn(userUuid),
    enabled: Boolean(userUuid),
    ...REFRESH_ON_RETURN,
  });

/**
 * The expert's open work, a list per group of the Tasks page: contracts to
 * sign, conflicts to confirm, invitations and assignments to answer, reports
 * to write, and how many other tasks wait in the portal.
 */
export const useExpertTasks = () => {
  const user = useCurrentUser();
  const userUuid = user?.uuid;
  const contracts = useExpertQuery(
    'contracts',
    userUuid,
    fetchMyUnsignedContracts,
  );
  const conflicts = useExpertQuery(
    'conflicts',
    userUuid,
    fetchMyConflictConfirmations,
  );
  const invitations = useExpertQuery(
    'invitations',
    userUuid,
    fetchMyOpenPoolInvitations,
  );
  const assignments = useExpertQuery(
    'assignments',
    userUuid,
    fetchMyOpenAssignmentBatches,
  );
  const tasks = useExpertQuery('tasks', userUuid, fetchMyTasks);

  const queries = [contracts, conflicts, invitations, assignments, tasks];
  const reports = useMemo(
    () => (tasks.data ?? []).filter(isReportTask),
    [tasks.data],
  );
  const otherCount = useMemo(
    () => (tasks.data ?? []).filter(isOtherTask).length,
    [tasks.data],
  );
  const pendingAssignments = (assignments.data ?? []).reduce(
    (count, batch) =>
      count +
      batch.items.filter(
        (item) => item.status === 'pending' && !item.is_expired,
      ).length,
    0,
  );

  return {
    contracts: contracts.data ?? [],
    conflicts: conflicts.data ?? [],
    invitations: invitations.data ?? [],
    assignments: assignments.data ?? [],
    reports,
    otherCount,
    /** What the sidebar counts: every item the page asks the user to act on. */
    count:
      (contracts.data?.length ?? 0) +
      (conflicts.data?.length ?? 0) +
      (invitations.data?.length ?? 0) +
      pendingAssignments +
      reports.length,
    isLoading: !user || queries.some((query) => query.isLoading),
    // A failed refetch keeps the loaded page rather than replace it.
    isError: queries.some((query) => query.isLoadingError),
    refetch: () => Promise.all(queries.map((query) => query.refetch())),
  };
};

export type ExpertTasks = ReturnType<typeof useExpertTasks>;
