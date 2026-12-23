import { Project, User } from 'waldur-js-client';

import { canSeeProjectBilling } from '@/permissions/projectBillingVisibility';
import { checkIsOwnerOrStaff } from '@/workspace/selectors';

type PolicyProject = Pick<
  Project,
  | 'uuid'
  | 'customer_uuid'
  | 'customer_project_billing_visibility'
  | 'customer_display_billing_info_in_projects'
  | 'is_removed'
>;

/** The API lets staff and owners of the organization change the policies. */
export const canManageProjectCostPolicies = (
  user: User,
  project: PolicyProject,
): boolean =>
  !!project &&
  !project.is_removed &&
  checkIsOwnerOrStaff({ uuid: project.customer_uuid }, user);

/** Whoever sees the project's costs sees its policies. Those who manage them
 * always do, also where the organization hides costs in its projects. */
export const canSeeProjectCostPolicies = (
  user: User,
  project: PolicyProject,
): boolean =>
  canSeeProjectBilling(user, project) ||
  (!!project && checkIsOwnerOrStaff({ uuid: project.customer_uuid }, user));
