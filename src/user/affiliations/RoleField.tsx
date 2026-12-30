import { RoleBadge } from 'waldur-projects';

import { ENV } from '@/core/config';
import { DASH_ESCAPE_CODE } from '@/table/constants';

import { RolePopover } from './RolePopover';

export const RoleField = ({ row }) =>
  row.role_name ? (
    <RoleBadge
      roleName={row.role_name}
      role={ENV.roles?.find((role) => role.name === row.role_name)}
    >
      <RolePopover roleName={row.role_name} />
    </RoleBadge>
  ) : (
    <>{DASH_ESCAPE_CODE}</>
  );
