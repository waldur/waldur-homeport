import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';

import {
  canCreateInfosystemsSomewhere,
  canUpdateCurrentInfosystems,
  canWriteInfosystems,
} from './permissions';

// As the server sends them: only the organization owner carries the
// infosystem permissions; project roles carry none.
const ROLES = [
  {
    name: 'CUSTOMER.OWNER',
    permissions: [
      PermissionEnum.CREATE_INFOSYSTEM,
      PermissionEnum.UPDATE_INFOSYSTEM,
      PermissionEnum.DELETE_INFOSYSTEM,
    ],
  },
  { name: 'CUSTOMER.EDITOR', permissions: [PermissionEnum.UPDATE_INFOSYSTEM] },
  { name: 'PROJECT.ADMIN', permissions: [] },
  {
    name: 'INFOSYSTEM.MANAGER',
    permissions: [
      PermissionEnum.VIEW_INFOSYSTEM,
      PermissionEnum.UPDATE_INFOSYSTEM,
      PermissionEnum.REQUEST_DR_OPERATION,
      PermissionEnum.CREATE_INFOSYSTEM_PERMISSION,
    ],
  },
  { name: 'INFOSYSTEM.VIEWER', permissions: [PermissionEnum.VIEW_INFOSYSTEM] },
  // A deployment may grant a project role the permission; the API checks it
  // on the organization only, so it still changes nothing.
  { name: 'PROJECT.CUSTOM', permissions: [PermissionEnum.UPDATE_INFOSYSTEM] },
];

const grant = (role_name: string, scope_type: string, scope_uuid: string) => ({
  role_name,
  scope_type,
  scope_uuid,
  customer_uuid: 'org-1',
});

const owner = {
  is_staff: false,
  permissions: [grant('CUSTOMER.OWNER', 'customer', 'org-1')],
} as any;
const editor = {
  is_staff: false,
  permissions: [grant('CUSTOMER.EDITOR', 'customer', 'org-1')],
} as any;
const projectMember = {
  is_staff: false,
  permissions: [
    grant('PROJECT.ADMIN', 'project', 'prj-1'),
    grant('PROJECT.CUSTOM', 'project', 'prj-1'),
  ],
} as any;

describe('infosystem permissions', () => {
  let roles;
  beforeEach(() => {
    roles = ENV.roles;
    ENV.roles = ROLES as any;
  });
  afterEach(() => {
    ENV.roles = roles;
  });

  it('lets an owner of the organization change and delete its infosystems', () => {
    expect(canWriteInfosystems(owner, 'org-1')).toBe(true);
    expect(
      canWriteInfosystems(owner, 'org-1', PermissionEnum.DELETE_INFOSYSTEM),
    ).toBe(true);
  });

  it('does not carry over to another organization', () => {
    expect(canWriteInfosystems(owner, 'org-2')).toBe(false);
  });

  it('lets a project member change nothing, even with a role that lists the permission', () => {
    expect(canWriteInfosystems(projectMember, 'org-1')).toBe(false);
    expect(
      canWriteInfosystems(
        projectMember,
        'org-1',
        PermissionEnum.DELETE_INFOSYSTEM,
      ),
    ).toBe(false);
    expect(canCreateInfosystemsSomewhere(projectMember)).toBe(false);
  });

  it('checks deleting on its own permission', () => {
    expect(canWriteInfosystems(editor, 'org-1')).toBe(true);
    expect(
      canWriteInfosystems(editor, 'org-1', PermissionEnum.DELETE_INFOSYSTEM),
    ).toBe(false);
  });

  it('lets staff do everything', () => {
    expect(canWriteInfosystems({ is_staff: true } as any, 'org-1')).toBe(true);
    expect(canCreateInfosystemsSomewhere({ is_staff: true } as any)).toBe(true);
  });

  it('needs an organization', () => {
    expect(canWriteInfosystems(owner, undefined)).toBe(false);
    expect(canCreateInfosystemsSomewhere(owner)).toBe(true);
    expect(canCreateInfosystemsSomewhere(undefined)).toBe(false);
  });

  it('guards the Manage tab on the role in the current organization', () => {
    const state = (user, customer) =>
      ({ workspace: { user, customer } }) as any;
    expect(canUpdateCurrentInfosystems(state(owner, { uuid: 'org-1' }))).toBe(
      true,
    );
    expect(
      canUpdateCurrentInfosystems(state(projectMember, { uuid: 'org-1' })),
    ).toBe(false);
    // The organization could not be read: nothing to manage.
    expect(canUpdateCurrentInfosystems(state(owner, null))).toBe(false);
  });

  describe('the team of one infosystem', () => {
    const manager = {
      is_staff: false,
      permissions: [grant('INFOSYSTEM.MANAGER', 'infosystem', 'is-1')],
    } as any;
    const viewer = {
      is_staff: false,
      permissions: [grant('INFOSYSTEM.VIEWER', 'infosystem', 'is-1')],
    } as any;

    it('lets a manager change that infosystem, request DR and run its team, and no other', () => {
      expect(canWriteInfosystems(manager, 'org-1', undefined, 'is-1')).toBe(
        true,
      );
      for (const permission of [
        PermissionEnum.REQUEST_DR_OPERATION,
        PermissionEnum.CREATE_INFOSYSTEM_PERMISSION,
      ]) {
        expect(canWriteInfosystems(manager, 'org-1', permission, 'is-1')).toBe(
          true,
        );
      }
      expect(
        canWriteInfosystems(
          manager,
          'org-1',
          PermissionEnum.DELETE_INFOSYSTEM,
          'is-1',
        ),
      ).toBe(false);
      expect(canWriteInfosystems(manager, 'org-1', undefined, 'is-2')).toBe(
        false,
      );
      // Nothing on the organization's other infosystems.
      expect(canWriteInfosystems(manager, 'org-1')).toBe(false);
    });

    it('lets a viewer change nothing', () => {
      expect(canWriteInfosystems(viewer, 'org-1', undefined, 'is-1')).toBe(
        false,
      );
    });

    it('opens the Edit view to a manager of the infosystem the transition names', () => {
      const state = { workspace: { user: manager, customer: null } } as any;
      const to = (uuid: string) => ({
        params: () => ({ infosystem_uuid: uuid }),
      });
      expect(canUpdateCurrentInfosystems(state, to('is-1'))).toBe(true);
      expect(canUpdateCurrentInfosystems(state, to('is-2'))).toBe(false);
    });
  });
});
