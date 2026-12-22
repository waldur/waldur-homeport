import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { MyTask } from 'waldur-js-client';
import {
  fetchMyEvaluatorRoles,
  fetchMyOpenAssignmentBatches,
  fetchMyOpenPoolInvitations,
  fetchMyOpenRoles,
  fetchMyRolesInEffect,
  fetchMyTasks,
  fetchMyUnsignedContracts,
  isAwaitingContract,
  isConflictToConfirm,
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
  enabled = true,
) =>
  useQuery({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, name, userUuid],
    queryFn: () => queryFn(userUuid),
    enabled: enabled && Boolean(userUuid),
    ...REFRESH_ON_RETURN,
  });

const withoutUpcoming = (tasks: MyTask[]) =>
  tasks.filter((task) => !task.is_upcoming);

/**
 * The user's tasks, read once for the whole app with the steps coming up
 * (`is_upcoming`), which only the Tasks page lists. Each hook selects what
 * it needs from the one cached list.
 */
const useMyTaskList = (select?: (tasks: MyTask[]) => MyTask[]) => {
  const userUuid = useCurrentUser()?.uuid;
  return useQuery({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'tasks', userUuid],
    queryFn: () => fetchMyTasks({ includeUpcoming: true }),
    enabled: Boolean(userUuid),
    select,
    ...REFRESH_ON_RETURN,
  });
};

/**
 * Everything waiting for the user, as a proposal and a panel read it: the
 * open work, without the steps not started yet.
 */
export const useMyTasks = () => useMyTaskList(withoutUpcoming);

/** The open work, followed by the steps coming up: the Tasks page's list. */
const useMyTasksWithUpcoming = () => useMyTaskList();

/** The proposals the user's evaluator roles open to them now. */
export const useMyRolesInEffect = () =>
  useExpertQuery(
    'roles-in-effect',
    useCurrentUser()?.uuid,
    fetchMyRolesInEffect,
  );

/** The user's evaluator roles on one proposal, in effect or not. */
export const useMyRolesOnProposal = (proposalUuid: string, enabled: boolean) =>
  useExpertQuery(
    `roles-on-${proposalUuid}`,
    useCurrentUser()?.uuid,
    (userUuid) => fetchMyEvaluatorRoles(userUuid, proposalUuid),
    enabled,
  );

/**
 * The expert's open work, a list per group of the Tasks page: contracts to
 * sign and the roles waiting for them, conflicts to confirm, invitations and
 * assignments to answer, reports to write, and how many other tasks wait in
 * the portal. The roles are read once for the two groups they fall in.
 */
export const useExpertTasks = () => {
  const user = useCurrentUser();
  const userUuid = user?.uuid;
  const contracts = useExpertQuery(
    'contracts',
    userUuid,
    fetchMyUnsignedContracts,
  );
  const roles = useExpertQuery('open-roles', userUuid, fetchMyOpenRoles);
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
  const tasks = useMyTasksWithUpcoming();

  const queries = [contracts, roles, invitations, assignments, tasks];
  const conflicts = useMemo(
    () => (roles.data ?? []).filter(isConflictToConfirm),
    [roles.data],
  );
  const awaitingContract = useMemo(
    () => (roles.data ?? []).filter(isAwaitingContract),
    [roles.data],
  );
  const reports = useMemo(
    () =>
      (tasks.data ?? []).filter(
        (task) => !task.is_upcoming && isReportTask(task),
      ),
    [tasks.data],
  );
  // Reports whose step has not started: listed, locked, and never counted.
  const upcoming = useMemo(
    () =>
      (tasks.data ?? []).filter(
        (task) => task.is_upcoming && isReportTask(task),
      ),
    [tasks.data],
  );
  const otherCount = useMemo(
    () =>
      (tasks.data ?? []).filter(
        (task) => !task.is_upcoming && isOtherTask(task),
      ).length,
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
    awaitingContract,
    conflicts,
    invitations: invitations.data ?? [],
    assignments: assignments.data ?? [],
    reports,
    upcoming,
    otherCount,
    /**
     * What the sidebar counts: the items the page asks the user to act on,
     * and the unsigned contracts. A role waiting for its contract is not
     * counted: nothing on it is the user's to do until the contract is,
     * nor is a report whose step has not started.
     */
    count:
      (contracts.data?.length ?? 0) +
      conflicts.length +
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
