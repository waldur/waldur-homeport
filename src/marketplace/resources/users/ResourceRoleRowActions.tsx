import { Fragment, FunctionComponent } from 'react';

import { translate } from '@/i18n';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { exportRoleField } from '@/user/affiliations/RolePopover';
import { useUser } from '@/workspace/hooks';

import { getTeamRoleActions } from './canManageResourceTeam';
import { DeleteUserAction } from './DeleteUserAction';
import { UpdateUserExpirationAction } from './UpdateUserExpirationAction';

interface ResourceRoleGrant {
  role_name: string;
  role_uuid: string;
  expiration_time?: string | null;
}

interface ResourceTeamMemberRow {
  uuid: string;
  full_name: string;
  username: string;
  role_name: string | null;
  role_uuid: string | null;
  expiration_time: string | null;
  roles?: ResourceRoleGrant[];
}

/** The direct resource roles of a team row, one entry per grant. */
const getDirectRoles = (row: ResourceTeamMemberRow): ResourceRoleGrant[] => {
  if (row.roles?.length) return row.roles;
  return row.role_name
    ? [
        {
          role_name: row.role_name,
          role_uuid: row.role_uuid,
          expiration_time: row.expiration_time,
        },
      ]
    : [];
};

/**
 * Row actions for the direct resource roles of a resource Team row: change
 * the expiration of, or remove, each role. Resource project grants have
 * their own actions in the expanded row. A row with several resource roles
 * names the role in each action, so the one acted on is unambiguous. Each
 * action shows only to whom may take it (see `getTeamRoleActions`).
 */
export const ResourceRoleRowActions: FunctionComponent<{
  row: ResourceTeamMemberRow;
  resourceUuid: string;
  projectUuid?: string;
  customerUuid?: string;
  refetch(): void;
}> = ({ row, resourceUuid, projectUuid, customerUuid, refetch }) => {
  const user = useUser();
  const roles = getDirectRoles(row);
  const { canUpdate, canDelete } = getTeamRoleActions(user, {
    scope: 'resource',
    scopeUuid: resourceUuid,
    projectUuid,
    customerUuid,
    memberUuid: row.uuid,
  });
  if (!roles.length || !(canUpdate || canDelete)) return null;
  const several = roles.length > 1;
  return (
    <ActionsDropdown row={row} refetch={refetch}>
      {roles.map((grant) => {
        const actionRow = {
          scope_type: 'resource' as const,
          scope_uuid: resourceUuid,
          role_name: grant.role_name,
          role_uuid: grant.role_uuid,
          user_uuid: row.uuid,
          user_full_name: row.full_name,
          user_username: row.username,
          expiration_time: grant.expiration_time ?? null,
        };
        const roleLabel = exportRoleField(grant);
        return (
          <Fragment key={grant.role_uuid ?? grant.role_name}>
            {canUpdate && (
              <UpdateUserExpirationAction
                row={actionRow}
                refetch={refetch}
                title={
                  several
                    ? translate('Update expiration of {role}', {
                        role: roleLabel,
                      })
                    : undefined
                }
              />
            )}
            {canDelete && (
              <DeleteUserAction
                row={actionRow}
                refetch={refetch}
                title={
                  several
                    ? translate('Remove {role}', { role: roleLabel })
                    : undefined
                }
              />
            )}
          </Fragment>
        );
      })}
    </ActionsDropdown>
  );
};
