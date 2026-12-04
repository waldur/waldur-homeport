import { PermissionEnum } from '@/permissions/enums';
import { useUser } from '@/workspace/hooks';

import { canWriteInfosystems } from './permissions';

// The queries are shared with the micro-apps (waldur-infosystem).
export {
  ANALYSIS_QUERY_KEY,
  BOUND_RESOURCES_QUERY_KEY,
  INFOSYSTEM_QUERY_KEY,
  useCurrentCost,
  useInfosystem,
  useOfferingPlans,
  usePlanInfo,
  useProjectName,
} from 'waldur-infosystem';

/**
 * May the user change the organization's infosystems, or the given one: its
 * details, its components and bindings? Seeing an infosystem does not imply
 * it: a project member sees the infosystems of the project's organization,
 * and a viewer in an infosystem's team sees that one.
 */
export const useCanManageInfosystems = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.UPDATE_INFOSYSTEM,
    infosystemUuid,
  );

/** May the user delete the organization's infosystems, or the given one? */
export const useCanDeleteInfosystems = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.DELETE_INFOSYSTEM,
    infosystemUuid,
  );

/** May the user start and abort the infosystem's DR operations? */
export const useCanRequestDr = (
  customerUuid: string | undefined,
  infosystemUuid?: string,
) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.REQUEST_DR_OPERATION,
    infosystemUuid,
  );

/** May the user create infosystems in the organization? */
export const useCanCreateInfosystems = (customerUuid: string | undefined) =>
  canWriteInfosystems(
    useUser(),
    customerUuid,
    PermissionEnum.CREATE_INFOSYSTEM,
  );
