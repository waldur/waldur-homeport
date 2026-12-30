import { getRoleColor as getSharedRoleColor } from 'waldur-projects';

import { ENV } from '@/core/config';

export const getRoleColor = (roleName: string) =>
  getSharedRoleColor(
    roleName,
    ENV.roles?.find((role) => role.name === roleName),
  );
