import { InviteRow } from 'waldur-projects';

import {
  getOnlyOneProjectManagerTooltip,
  isInvitationRowProjectManagerBlocked,
  isOnlyOneProjectManagerEnabled,
  isProjectManagerRole,
} from '@/project/team/onlyOneProjectManager';
import { useProjectsActiveManagerMap } from '@/project/team/useProjectHasActiveManager';

/** Why the rows can't be sent: they invite a second manager to a project where
 * only one is allowed, or whether it has one is still being checked. */
export const useProjectManagerInviteBlock = (
  rows: InviteRow[],
  defaultProjectUuid?: string,
): string | undefined => {
  const projectUuids = [
    defaultProjectUuid,
    ...rows.map((row) => row?.role_project?.project?.uuid),
  ].filter(Boolean);
  const { managerMap, isLoading } = useProjectsActiveManagerMap(projectUuids);

  const hasProjectManagerInvite = rows.some(
    (row) =>
      isProjectManagerRole(row?.role_project?.role) &&
      Boolean(row?.role_project?.project?.uuid ?? defaultProjectUuid),
  );
  const isBlocked = rows.some((row) =>
    isInvitationRowProjectManagerBlocked(row, managerMap, defaultProjectUuid),
  );
  const isChecking =
    isOnlyOneProjectManagerEnabled() && hasProjectManagerInvite && isLoading;

  return isBlocked || isChecking
    ? getOnlyOneProjectManagerTooltip()
    : undefined;
};
