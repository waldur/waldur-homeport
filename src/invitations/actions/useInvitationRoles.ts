import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { rolesList } from 'waldur-js-client';

import { getAllPages } from '@/core/api';
import { ENV } from '@/core/config';
import { translate } from '@/i18n';
import { Role } from '@/permissions/types';
import { filterGrantableRoles } from '@/permissions/utils';
import {
  getOnlyOneProjectManagerTooltip,
  isOnlyOneProjectManagerEnabled,
  isProjectManagerRole,
} from '@/project/team/onlyOneProjectManager';
import { useProjectHasActiveManager } from '@/project/team/useProjectHasActiveManager';

import { InvitationPolicyService } from './InvitationPolicyService';
import { InvitationContext } from './types';

/** The roles the viewer can invite to, and the ones a row starts with. */
export const useInvitationRoles = (context: InvitationContext) => {
  const defaultProject = useMemo(
    () =>
      context.roleTypes?.includes('project')
        ? context.project || context.customer?.projects?.[0]
        : undefined,
    [context],
  );

  // When inviting into an organization, offer that org's roles (system +
  // org-private clones, minus concealed). The global ENV.roles list is not used
  // here because it would expose other organizations' private roles.
  const customerUuid = context.customer?.uuid;
  const { data: scopedRoles } = useQuery({
    queryKey: ['available-roles-for-customer', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        rolesList({ query: { available_for_customer: customerUuid, page } }),
      ),
    enabled: Boolean(customerUuid) && !context.rolesOverride,
    staleTime: 5 * 60 * 1000,
  });

  // Only when the invite is pinned to a project can the PM option be greyed
  // out up front; at organization scope the project is chosen after the role,
  // so the footer gate handles it there.
  const { data: projectHasManager, isPending: isCheckingManager } =
    useProjectHasActiveManager(context.project?.uuid);
  // No cached answer on open (gcTime: 0), so hold the role until the check
  // returns. A pending invitation does not count as a manager.
  const managerRoleTaken =
    Boolean(projectHasManager) ||
    (isOnlyOneProjectManagerEnabled() &&
      Boolean(context.project?.uuid) &&
      isCheckingManager);

  // Enabling/disabling roles toggles their 'is_active' property; therefore, we filter based on that property
  const roles = useMemo(() => {
    const disableTakenProjectManager = (_roles: Role[]) =>
      managerRoleTaken
        ? _roles.map((role) =>
            isProjectManagerRole(role)
              ? {
                  ...role,
                  is_active: false,
                  tooltip: getOnlyOneProjectManagerTooltip(),
                }
              : role,
          )
        : _roles;

    if (context.rolesOverride) {
      // Scoped caller (e.g. resource invite) supplied a backend-filtered list;
      // use it verbatim and skip ENV.roles + policy filtering.
      return disableTakenProjectManager(
        context.rolesOverride.filter((role) => role.is_active !== false),
      );
    }
    // Fall back to [] (not ENV.roles) while the scoped fetch is in flight, so
    // no other organization's clones flash into the picker.
    const baseRoles = customerUuid ? (scopedRoles ?? []) : ENV.roles;
    const _roles = context.roles
      ? baseRoles.filter((role) => context.roles.includes(role.name))
      : filterGrantableRoles(
          baseRoles.filter(
            (role) =>
              InvitationPolicyService.canManageRole(context, role) &&
              role.is_active,
          ),
          context.user,
          // On a project team managed through a project role, nothing beyond
          // that role is offered (as the backend refuses it).
          {
            customerId: context.customer?.uuid,
            projectId: context.project?.uuid,
            scopeId: context.scope?.uuid,
          },
        );
    if (defaultProject) {
      return disableTakenProjectManager(_roles);
    }
    return _roles.map((role) => ({
      ...role,
      is_active: !role.name.startsWith('PROJECT'),
      tooltip: translate('There are no projects.'),
    }));
  }, [context, defaultProject, customerUuid, scopedRoles, managerRoleTaken]);

  const defaultRole = useMemo(
    () => (roles.length > 0 ? roles[0] : null),
    [roles, context],
  );

  return { roles, defaultRole, defaultProject };
};
