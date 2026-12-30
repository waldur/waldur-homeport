import { ReactNode, useMemo } from 'react';
import { formatDate, translate } from 'waldur-i18n-runtime';
import { UserRoleDetails } from 'waldur-js-client';
import {
  Column,
  DASH_ESCAPE_CODE,
  Table,
  TableColumns,
  TableProps,
} from 'waldur-table';
import { Avatar } from 'waldur-ui';

import { RoleBadge, TeamRole } from './roles';
import { ServiceAccountBadge } from './ServiceAccountBadge';

export const renderRoleExpirationDate = (row) => {
  return row.expiration_time
    ? formatDate(row.expiration_time)
    : DASH_ESCAPE_CODE;
};

/** All role names on a row — one per roles[] grant when the endpoint
 * provides them (resource team), else the scalar role_name. */
const getRowRoleNames = (row): string[] => {
  if (Array.isArray(row.roles) && row.roles.length > 0) {
    return row.roles.map((grant) => grant.role_name);
  }
  return row.role_name ? [row.role_name] : [];
};

const findRole = (roles: TeamRole[], name: string) =>
  roles.find((role) => role.name === name);

export interface TeamTableProps<T> extends TableProps<T> {
  /** The deployment's roles, for their names and colours and to filter by. */
  roles: TeamRole[];
  /** A row's role, in place of its badge alone. Keep it stable. */
  renderRole?: (row: T) => ReactNode;
  /** The username column is shown unless the viewer hides it; else the other
   * way round. */
  showUsername?: boolean;
  context?: 'project' | 'organization' | 'resource_project';
  userFieldPrefix?: string;
  hideRole?: boolean;
  /** Hide the "Role expiration" column (e.g. reviewers, for whom the backend
   * omits expiration_time). */
  hideExpiration?: boolean;
  /**
   * Extra columns appended to the default Member/Email/Username/Role/Expiration
   * set. Useful for surfacing context-specific data per scope.
   */
  extraColumns?: Column<T>[];
  /**
   * Optional small inline hint rendered next to the role (or in place of
   * a missing role). The resource Team tab uses this to show
   * "in N projects" for users who only have sub-project grants.
   */
  roleSuffix?: (row: T) => ReactNode;
}

interface TeamTableRow extends Partial<
  Pick<
    UserRoleDetails,
    | 'user_full_name'
    | 'user_username'
    | 'user_email'
    | 'user_image'
    | 'user_is_service_account'
    | 'role_name'
    | 'expiration_time'
  >
> {
  uuid?: string;
  username?: string;
  email?: string;
  image?: string;
  full_name?: string;
  is_service_account?: boolean;
}

/** The people of a team, with their roles. */
export const TeamTable = <T extends TeamTableRow = TeamTableRow>({
  roles,
  renderRole,
  showUsername,
  context,
  userFieldPrefix: prefix = '',
  hideRole,
  hideExpiration,
  extraColumns,
  roleSuffix,
  ...props
}: TeamTableProps<T>) => {
  const getKey = (field) => (prefix + field) as keyof TeamTableRow;
  const getField = (row, field) => row[getKey(field)];

  const columns = useMemo<TableColumns<T>>(
    () => [
      {
        title: translate('Member'),
        render: ({ row }) => (
          <div className="flex min-w-0 items-center gap-1.5">
            <Avatar
              name={getField(row, 'full_name')}
              src={getField(row, 'image')}
              size={32}
            />
            <p className="mb-0 min-w-0 truncate">
              {getField(row, 'full_name') || DASH_ESCAPE_CODE}
            </p>
            <ServiceAccountBadge show={getField(row, 'is_service_account')} />
          </div>
        ),

        export: getKey('full_name'),
        id: 'member',
        keys: [
          getKey('full_name'),
          getKey('username'),
          getKey('image'),
          // Only the role rows (user_*) carry the flag.
          ...(prefix === 'user_' ? [getKey('is_service_account')] : []),
        ],
        copyField: (row) => getField(row, 'full_name'),
      },
      {
        title: translate('Email'),
        render: ({ row }) => getField(row, 'email') || DASH_ESCAPE_CODE,
        export: getKey('email'),
        id: 'email',
        keys: [getKey('email')],
        copyField: (row) => getField(row, 'email'),
      },
      {
        title: translate('Username'),
        render: ({ row }) => getField(row, 'username') || DASH_ESCAPE_CODE,
        export: getKey('username'),
        id: 'username',
        keys: [getKey('username')],
        optional: !showUsername,
        copyField: (row) => getField(row, 'username'),
      },
      !hideRole && {
        title:
          context === 'organization'
            ? translate('Role in organization')
            : context === 'project'
              ? translate('Role in project')
              : translate('Role'),
        render: ({ row }) => {
          const suffix = roleSuffix ? roleSuffix(row as T) : null;
          return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              {renderRole ? (
                renderRole(row as T)
              ) : row.role_name ? (
                <RoleBadge
                  roleName={row.role_name}
                  role={findRole(roles, row.role_name)}
                />
              ) : (
                DASH_ESCAPE_CODE
              )}
              {suffix && (
                <span className="text-quaternary small">{suffix}</span>
              )}
            </span>
          );
        },
        className: 'w-1/4',
        filter:
          context === 'organization'
            ? 'organization_role'
            : context === 'project'
              ? 'project_role'
              : 'role',
        inlineFilter: (row) =>
          roles.filter((role) => getRowRoleNames(row).includes(role.name)),
        export: (row) =>
          getRowRoleNames(row)
            .map((name) => findRole(roles, name)?.description || name)
            .join(', ') || DASH_ESCAPE_CODE,
        id: 'role_name',
        keys: ['role_name'],
      },
      !hideExpiration && {
        title: translate('Role expiration'),
        render: ({ row }) => renderRoleExpirationDate(row),
        className: 'w-[45px]',
        export: (row) => renderRoleExpirationDate(row),
        id: 'expiration_time',
        keys: ['expiration_time'],
      },
      ...(extraColumns ?? []),
    ],
    [
      context,
      extraColumns,
      roleSuffix,
      hideRole,
      hideExpiration,
      roles,
      renderRole,
      showUsername,
    ],
  );

  return (
    <Table<T>
      title={translate('Team')}
      columns={columns}
      verboseName={translate('team members')}
      hasQuery={true}
      enableExport
      hasOptionalColumns
      showPageSizeSelector
      {...props}
    />
  );
};
