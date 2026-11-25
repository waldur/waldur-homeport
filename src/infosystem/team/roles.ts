import { useQuery } from '@tanstack/react-query';
import { rolesList } from 'waldur-js-client';

import { getAllPages } from '@/core/api';
import { translate } from '@/i18n';
import { Role } from '@/permissions/types';

/**
 * Roles grantable on an infosystem: the system ones (manager, viewer, DR
 * service) and an organization's own clones of them, filtered as the grant
 * itself is checked.
 */
export const useInfosystemRoles = (customerUuid: string | null | undefined) =>
  useQuery<Role[]>({
    queryKey: ['infosystem-scope-roles', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        rolesList({
          query: {
            content_type: 'infosystem',
            available_for_customer: customerUuid,
            is_active: true,
            page,
          },
        }),
      ),
    enabled: Boolean(customerUuid),
    staleTime: 5 * 60 * 1000,
  });

/** What holding a system role on an infosystem lets a person do. */
export const infosystemRoleSummary = (role: Pick<Role, 'name'>) => {
  switch (role.name) {
    case 'INFOSYSTEM.MANAGER':
      return translate(
        'Changes the infosystem, its components and its DR policy, starts its backups, and runs its team.',
      );
    case 'INFOSYSTEM.VIEWER':
      return translate('Sees the infosystem, and changes nothing.');
    case 'INFOSYSTEM.DR_APPROVER':
      return translate(
        "Approves gates of a recovery; can't approve one they requested.",
      );
    case 'INFOSYSTEM.DR_SERVICE':
      return translate(
        "For the DR agent's account; it may claim and report DR operations only.",
      );
    default:
      return undefined;
  }
};
