import { useQuery } from '@tanstack/react-query';
import { Proposal } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { reviewerAssignmentBlocker } from '@/proposals/assignments/reviewerAssignment';
import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
} from '@/proposals/workflow/queries';
import { useUser } from '@/workspace/hooks';

export const CreateManualAssignmentDialog = lazyComponent(() =>
  import('@/proposals/assignments/CreateManualAssignmentDialog').then(
    (module) => ({ default: module.CreateManualAssignmentDialog }),
  ),
);

/**
 * Whether the user may assign reviewers to the proposal's call, and if so why
 * not to this proposal now (``reviewerAssignmentBlocker``), or null when they
 * can. Shared by the proposal row, the detail view and the call's selection,
 * so the three agree.
 */
export const useReviewerAssignment = (
  proposal: Proposal,
): { canManage: boolean; blocker: string | null } => {
  const user = useUser();
  // A boolean, not hasPermission's bare result: an undefined `enabled` is
  // React Query's default, true, and asked for the steps on everyone's behalf.
  const canManage = Boolean(
    hasPermission(user, {
      permission: PermissionEnum.MANAGE_PROPOSAL_REVIEW,
      scopeId: proposal.call_uuid,
      callOrganizerId: proposal.call_managing_organisation_uuid,
    }),
  );
  // The proposal names its step by key; the call's steps say who completes
  // it. The list is shared with the proposal list's step column, so a queue
  // of proposals costs one fetch per call.
  const { data: callSteps } = useQuery({
    queryKey: callWorkflowStepsKey(proposal.call_uuid),
    queryFn: () => fetchCallWorkflowSteps(proposal.call_uuid),
    staleTime: 5 * 60 * 1000,
    enabled: canManage && Boolean(proposal.workflow_step),
    // The permission above is checked client-side; a viewer the backend
    // does not let read the call's steps falls back to the default review
    // steps instead of leaving the page.
    retry: false,
    meta: { skipGlobalErrorRedirect: true },
  });
  return {
    canManage,
    blocker: canManage ? reviewerAssignmentBlocker(proposal, callSteps) : null,
  };
};

/** Whether a reviewer may be assigned to the proposal right now. */
export const useCanCreateReview = (proposal: Proposal): boolean => {
  const { canManage, blocker } = useReviewerAssignment(proposal);
  return canManage && !blocker;
};
