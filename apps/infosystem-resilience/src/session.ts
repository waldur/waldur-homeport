import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  canWriteInfosystems,
  FeatureFlags,
  INFOSYSTEM_PERMISSIONS,
  isDisasterRecoveryOn,
  isInfosystemsOn,
  isResilienceOn,
  useInfosystem,
} from 'waldur-infosystem';
import { customersRetrieve, rolesList } from 'waldur-js-client';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { mergeFeatureFlags, useCurrentUser, useGrants } from 'waldur-shell';

import { useRoute } from './router';

/**
 * What the portal's workspace gave the DR pages, for this app: the
 * environment and organization the URL names, the user's roles, the server's
 * roles with their names, and the feature flags.
 */
export interface RoleInfo {
  name: string;
  description?: string;
  permissions: string[];
  is_active?: boolean;
}

let roles: RoleInfo[] = [];
let deploymentFeatures: FeatureFlags | undefined;
// The signed-in user's own values of the user-scoped flags (/users/me/),
// which feature rules set per user: laid over the deployment's, as the
// portal and the app launcher do.
let userFeatures: Record<string, Record<string, boolean>> | undefined;

const features = (): FeatureFlags =>
  mergeFeatureFlags(
    (deploymentFeatures ?? {}) as Record<string, Record<string, boolean>>,
    userFeatures,
  );

/** Takes the signed-in user's flags; call it inside the AppShell. */
export const useUserFeatures = () => {
  userFeatures = useCurrentUser()?.features;
};

/** Read once before the pages render (see App). */
export const loadSession = async () => {
  const [config, list] = await Promise.all([
    fetchRuntimeConfig(),
    getAllPages((page) =>
      rolesList({
        query: {
          field: ['name', 'description', 'permissions', 'is_active'],
          page,
          page_size: MAX_PAGE_SIZE,
        },
      }),
    ),
  ]);
  deploymentFeatures = config.FEATURES as FeatureFlags;
  roles = list.map((role) => ({
    name: role.name,
    description: role.description,
    permissions: role.permissions ?? [],
    is_active: role.is_active,
  }));
  return true;
};

/** Sets the server's roles; loadSession does, and tests. */
export const setRoles = (list: RoleInfo[]) => {
  roles = list;
};

/** The server's roles, as the portal keeps them in ENV.roles. */
export const getRoles = () => roles;

/** A role's description, or its name. */
export const formatRole = (name: string | null | undefined) =>
  name
    ? roles.find((role) => role.name === name)?.description || name
    : undefined;

/** The infosystems themselves: the organization's start page needs them. */
export const isInfosystemsVisible = () => isInfosystemsOn(features());

export const isResilienceVisible = () => isResilienceOn(features());

export const isDisasterRecoveryVisible = () => isDisasterRecoveryOn(features());

export const PermissionEnum = {
  APPROVE_DR_GATE: INFOSYSTEM_PERMISSIONS.APPROVE_DR_GATE,
  CREATE_INFOSYSTEM_PERMISSION: INFOSYSTEM_PERMISSIONS.CREATE_PERMISSION,
};

/** The signed-in user, as the permission checks read them. */
export const useUser = () => useGrants().data;

export { canWriteInfosystems };

// The query keys the portal's hooks module gave the pages.
export {
  ANALYSIS_QUERY_KEY,
  BOUND_RESOURCES_QUERY_KEY,
  INFOSYSTEM_QUERY_KEY,
} from 'waldur-infosystem';

/** The environment the URL names. */
export const useCurrentInfosystem = () => {
  const uuid = useRoute().environmentUuid;
  // Nothing asked while the infosystems are off for the user, or before the
  // session tells.
  return useInfosystem(isInfosystemsVisible() ? uuid : '');
};

/** The organization the URL names. */
export const useCustomer = () => {
  const uuid = useRoute().customerUuid;
  return uuid ? { uuid } : undefined;
};

export const useCanManageInfosystems = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    INFOSYSTEM_PERMISSIONS.UPDATE,
    infosystemUuid,
  );

export const useCanRequestDr = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    INFOSYSTEM_PERMISSIONS.REQUEST_DR_OPERATION,
    infosystemUuid,
  );

/** Organization or customer names for the settings page header. */
export const useCustomerName = (customerUuid?: string) =>
  useQuery({
    queryKey: ['infosystem-resilience', 'customer', customerUuid],
    queryFn: () =>
      customersRetrieve({
        path: { uuid: customerUuid },
        query: { field: ['uuid', 'name'] },
      }).then((response) => response.data.name),
    enabled: Boolean(customerUuid),
  });
