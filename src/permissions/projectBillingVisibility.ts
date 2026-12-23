import { ProjectBillingVisibilityEnum, User } from 'waldur-js-client';

import { RoleEnum } from './enums';

export type ProjectBillingVisibility = ProjectBillingVisibilityEnum;

/** The project fields the visibility rule reads. */
export const PROJECT_BILLING_FIELDS = [
  'uuid',
  'customer_uuid',
  'customer_project_billing_visibility',
  'customer_display_billing_info_in_projects',
] as const;

export interface ProjectBillingScope {
  uuid?: string;
  customer_uuid?: string;
  customer_project_billing_visibility?: ProjectBillingVisibility | string;
  /** Deprecated on/off flag, read when the visibility is not returned. */
  customer_display_billing_info_in_projects?: boolean;
}

// The project roles that see costs when the organization shows them to
// managers only. Kept in step with PROJECT_BILLING_MANAGER_ROLES in Mastermind.
const BILLING_MANAGER_ROLES: string[] = [
  RoleEnum.PROJECT_MANAGER,
  RoleEnum.PROJECT_ADMIN,
];

export const getProjectBillingVisibility = (
  project: ProjectBillingScope | null | undefined,
): ProjectBillingVisibility => {
  const visibility = project?.customer_project_billing_visibility;
  if (visibility === 'none' || visibility === 'managers') {
    return visibility;
  }
  if (visibility === 'all') {
    return 'all';
  }
  return project?.customer_display_billing_info_in_projects === false
    ? 'none'
    : 'all';
};

export interface CustomerBillingScope {
  uuid?: string;
  project_billing_visibility?: ProjectBillingVisibility | string;
  /** Deprecated on/off flag, read when the visibility is not returned. */
  display_billing_info_in_projects?: boolean;
}

/**
 * May the user see the costs of at least one of the organization's projects
 * through their own roles? The organization-wide counterpart of
 * canSeeProjectBilling, for views that are not about one project, such as an
 * offering's price list.
 */
export const canSeeBillingInCustomerProjects = (
  user:
    Pick<User, 'is_staff' | 'is_support' | 'permissions'> | null | undefined,
  customer: CustomerBillingScope | null | undefined,
): boolean => {
  const visibility = getProjectBillingVisibility(
    customer && {
      customer_project_billing_visibility: customer.project_billing_visibility,
      customer_display_billing_info_in_projects:
        customer.display_billing_info_in_projects,
    },
  );
  if (visibility === 'all') {
    return true;
  }
  if (visibility === 'none' || !user || !customer?.uuid) {
    return false;
  }
  if (user.is_staff || user.is_support) {
    return true;
  }
  return (
    user.permissions?.some(
      ({ scope_type, scope_uuid, role_name, customer_uuid }) =>
        (scope_type === 'customer' && scope_uuid === customer.uuid) ||
        (scope_type === 'project' &&
          customer_uuid === customer.uuid &&
          BILLING_MANAGER_ROLES.includes(role_name)),
    ) ?? false
  );
};

/**
 * May the user see the costs and credit of a project in the project's own
 * views? The organization decides: nobody, managers and administrators of the
 * project, or everyone in it. With "managers", staff, support and anyone with
 * a role on the organization see them too, as the API returns them to those
 * users. With "none" the project views hide them from everyone, as they
 * always did; the organization's own views still show them.
 */
export const canSeeProjectBilling = (
  user:
    Pick<User, 'is_staff' | 'is_support' | 'permissions'> | null | undefined,
  project: ProjectBillingScope | null | undefined,
): boolean => {
  const visibility = getProjectBillingVisibility(project);
  if (visibility === 'all') {
    return true;
  }
  if (visibility === 'none' || !user || !project) {
    return false;
  }
  if (user.is_staff || user.is_support) {
    return true;
  }
  return (
    user.permissions?.some(
      ({ scope_type, scope_uuid, role_name }) =>
        (scope_type === 'customer' &&
          !!project.customer_uuid &&
          scope_uuid === project.customer_uuid) ||
        (scope_type === 'project' &&
          scope_uuid === project.uuid &&
          BILLING_MANAGER_ROLES.includes(role_name)),
    ) ?? false
  );
};
