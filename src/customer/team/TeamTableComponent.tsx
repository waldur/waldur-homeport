import { ComponentProps } from 'react';

import { TeamTable } from 'waldur-projects';

import { ENV } from '@/core/config';
import { isFeatureVisible } from '@/features/connect';
import { UserFeatures } from '@/FeaturesEnums';
import { GenericPermission } from '@/permissions/types';
import { SramTeamMarker } from '@/sram/SramBadge';
import { TableNav } from '@/table/TableNav';
import { MemberSyncStateIndicator } from '@/user/affiliations/MemberSyncStateIndicator';
import { RoleField } from '@/user/affiliations/RoleField';

export { renderRoleExpirationDate } from 'waldur-projects';

interface GenericTeamMember extends Partial<GenericPermission> {
  uuid?: string;
  username?: string;
  email?: string;
  image?: string;
  full_name?: string;
  is_service_account?: boolean;
}

/** A row's role, or one badge per grant: the resource team endpoint returns
 * every resource-scope grant in roles[], other lists only the scalar
 * role_name. */
const renderRole = (row) =>
  Array.isArray(row.roles) && row.roles.length > 0 ? (
    row.roles.map((grant) => (
      <span key={grant.role_uuid} className="inline-flex items-center gap-1">
        <RoleField row={grant} />
        <MemberSyncStateIndicator grant={grant} />
      </span>
    ))
  ) : (
    <>
      <RoleField row={row} />
      <SramTeamMarker source={row.source} roleName={row.role_name} />
    </>
  );

type TeamTableComponentProps<T extends GenericTeamMember> = Omit<
  ComponentProps<typeof TeamTable<T>>,
  'roles' | 'renderRole' | 'showUsername'
>;

/** The shared team table, with the portal's roles, their details and its
 * markers for SRAM and for access not yet applied. */
export const TeamTableComponent = <
  T extends GenericTeamMember = GenericTeamMember,
>({
  tabs,
  nav,
  ...props
}: TeamTableComponentProps<T>) => (
  <TeamTable<T>
    {...props}
    nav={nav ?? (tabs?.length ? <TableNav tabs={tabs} /> : undefined)}
    roles={ENV.roles}
    renderRole={renderRole}
    showUsername={isFeatureVisible(UserFeatures.show_username)}
  />
);
