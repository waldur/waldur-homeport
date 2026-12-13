import { describe, expect, it } from 'vitest';
import { Permission, User } from 'waldur-js-client';

import { RoleEnum } from './enums';
import {
  canSeeBillingInCustomerProjects,
  canSeeProjectBilling,
  getProjectBillingVisibility,
} from './projectBillingVisibility';

const project = (visibility?: string, legacyFlag?: boolean) => ({
  uuid: 'project-1',
  customer_uuid: 'customer-1',
  customer_project_billing_visibility: visibility,
  customer_display_billing_info_in_projects: legacyFlag,
});

const permission = (
  scope_type: string,
  scope_uuid: string,
  role_name: string,
  customer_uuid = 'customer-1',
): Permission =>
  ({ scope_type, scope_uuid, role_name, customer_uuid }) as Permission;

const makeUser = (overrides: Partial<User> = {}): User =>
  ({
    is_staff: false,
    is_support: false,
    permissions: [],
    ...overrides,
  }) as User;

const member = makeUser({
  permissions: [permission('project', 'project-1', RoleEnum.PROJECT_MEMBER)],
});
const manager = makeUser({
  permissions: [permission('project', 'project-1', RoleEnum.PROJECT_MANAGER)],
});
const admin = makeUser({
  permissions: [permission('project', 'project-1', RoleEnum.PROJECT_ADMIN)],
});
const owner = makeUser({
  permissions: [permission('customer', 'customer-1', RoleEnum.CUSTOMER_OWNER)],
});

describe('getProjectBillingVisibility', () => {
  it('reads the visibility', () => {
    expect(getProjectBillingVisibility(project('managers'))).toBe('managers');
  });

  it('falls back to the deprecated flag', () => {
    expect(getProjectBillingVisibility(project(undefined, false))).toBe('none');
    expect(getProjectBillingVisibility(project(undefined, true))).toBe('all');
  });

  it('shows costs when nothing is known', () => {
    expect(getProjectBillingVisibility(undefined)).toBe('all');
  });
});

describe('canSeeProjectBilling', () => {
  it('shows costs to everyone in the project with "all"', () => {
    expect(canSeeProjectBilling(member, project('all'))).toBe(true);
  });

  it('hides costs from everyone in the project views with "none"', () => {
    expect(canSeeProjectBilling(manager, project('none'))).toBe(false);
    expect(canSeeProjectBilling(owner, project('none'))).toBe(false);
  });

  it('hides costs from a member with "managers"', () => {
    expect(canSeeProjectBilling(member, project('managers'))).toBe(false);
  });

  it('shows costs to managers and administrators with "managers"', () => {
    expect(canSeeProjectBilling(manager, project('managers'))).toBe(true);
    expect(canSeeProjectBilling(admin, project('managers'))).toBe(true);
  });

  it('shows costs to organization roles, staff and support with "managers"', () => {
    expect(canSeeProjectBilling(owner, project('managers'))).toBe(true);
    expect(
      canSeeProjectBilling(makeUser({ is_staff: true }), project('managers')),
    ).toBe(true);
    expect(
      canSeeProjectBilling(makeUser({ is_support: true }), project('managers')),
    ).toBe(true);
  });

  it('ignores a manager role on another project', () => {
    const elsewhere = makeUser({
      permissions: [permission('project', 'other', RoleEnum.PROJECT_MANAGER)],
    });
    expect(canSeeProjectBilling(elsewhere, project('managers'))).toBe(false);
  });
});

describe('canSeeBillingInCustomerProjects', () => {
  const customer = (visibility?: string, legacyFlag?: boolean) => ({
    uuid: 'customer-1',
    project_billing_visibility: visibility,
    display_billing_info_in_projects: legacyFlag,
  });

  it('shows costs to everyone with "all" and to nobody with "none"', () => {
    expect(canSeeBillingInCustomerProjects(member, customer('all'))).toBe(true);
    expect(canSeeBillingInCustomerProjects(manager, customer('none'))).toBe(
      false,
    );
  });

  it('falls back to the deprecated flag', () => {
    expect(
      canSeeBillingInCustomerProjects(member, customer(undefined, false)),
    ).toBe(false);
    expect(
      canSeeBillingInCustomerProjects(member, customer(undefined, true)),
    ).toBe(true);
  });

  it('with "managers", hides costs from a member of its projects', () => {
    expect(canSeeBillingInCustomerProjects(member, customer('managers'))).toBe(
      false,
    );
  });

  it('with "managers", shows costs to a manager or admin of one of its projects', () => {
    expect(canSeeBillingInCustomerProjects(manager, customer('managers'))).toBe(
      true,
    );
    expect(canSeeBillingInCustomerProjects(admin, customer('managers'))).toBe(
      true,
    );
  });

  it('with "managers", shows costs to organization roles, staff and support', () => {
    expect(canSeeBillingInCustomerProjects(owner, customer('managers'))).toBe(
      true,
    );
    expect(
      canSeeBillingInCustomerProjects(
        makeUser({ is_support: true }),
        customer('managers'),
      ),
    ).toBe(true);
  });

  it('ignores a manager role in another organization', () => {
    const elsewhere = makeUser({
      permissions: [
        permission('project', 'p2', RoleEnum.PROJECT_MANAGER, 'customer-2'),
      ],
    });
    expect(
      canSeeBillingInCustomerProjects(elsewhere, customer('managers')),
    ).toBe(false);
  });
});
