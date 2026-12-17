import { Permission } from 'waldur-js-client';

import { translate } from '@/i18n';
import { hasCallVocabulary } from '@/marketplace/serviceAccessMode';
import { ROLE_TYPES } from '@/permissions/constants';
import { Role, RoleType } from '@/permissions/types';
import { formatRole } from '@/permissions/utils';
import { DASH_ESCAPE_CODE } from '@/table/constants';

export const formatUserStatus = (user) => {
  if (!user) {
    return '—';
  }
  if (user.is_staff && !user.is_support) {
    return translate('Staff');
  } else if (user.is_staff && user.is_support) {
    return translate('Staff and Support user');
  } else if (!user.is_staff && user.is_support) {
    return translate('Support user');
  } else {
    return translate('Regular user');
  }
};

export const formatLifetime = (input: number) => {
  if (input === null || input === 0) {
    return translate('token will not timeout');
  }
  const minutes = Math.floor(input / 60);
  const hours = Math.floor(minutes / 60);
  const extraMinutes = minutes % 60;
  if (minutes === 0) {
    return `${input} sec`;
  } else if (hours === 0) {
    return `${minutes} min`;
  } else {
    return extraMinutes > 0 ? `${hours} h ${extraMinutes} min` : `${hours} h`;
  }
};

export const getRoleFilterOptions = () => [
  {
    label: translate('Staff'),
    value: 'is_staff',
  },
  {
    label: translate('Support'),
    value: 'is_support',
  },
];

export const getUserStatusFilterOptions = () => [
  {
    label: translate('Active'),
    value: true,
  },
  {
    label: translate('Disabled'),
    value: false,
  },
];

export const formatUserIsActive = (user) =>
  user.is_active ? translate('Active') : translate('Disabled');

/** The fields of a role grant the users table reads. */
export type RoleGrant = Pick<
  Permission,
  'role_name' | 'role_description' | 'scope_type' | 'scope_name'
> &
  Partial<Pick<Permission, 'scope_uuid' | 'customer_name'>>;

export interface RoleGrantGroup {
  scopeType: string;
  label: string;
  grants: RoleGrant[];
}

/** Scope types in the order the table lists them, then any other in ROLE_TYPES order. */
const SCOPE_TYPE_ORDER = [
  'customer',
  'project',
  'call',
  'proposal',
  'offering',
  ...ROLE_TYPES.map(({ value }) => value),
];

const scopeRank = (scopeType: string) => {
  const index = SCOPE_TYPE_ORDER.indexOf(scopeType as RoleType);
  return index === -1 ? SCOPE_TYPE_ORDER.length : index;
};

export const getScopeTypeLabel = (scopeType: string) =>
  ROLE_TYPES.find(({ value }) => value === scopeType)?.label || scopeType;

/**
 * "Role · scope name". A project is named with its organization, since
 * project names repeat across organizations.
 */
export const formatRoleGrant = (grant: RoleGrant) => {
  const role =
    formatRole(
      grant.role_name,
      grant.scope_type as RoleType,
      grant.role_description,
    ) || grant.role_name;
  const scope =
    grant.scope_type === 'project' && grant.customer_name
      ? `${grant.customer_name} / ${grant.scope_name}`
      : grant.scope_name;
  return scope ? `${role} · ${scope}` : role;
};

/** Grants grouped by scope type, groups and grants in a stable order. */
export const groupRoleGrants = (
  grants: RoleGrant[] | null | undefined,
  scopeTypes?: string[],
): RoleGrantGroup[] => {
  const groups = new Map<string, RoleGrant[]>();
  (grants ?? []).forEach((grant) => {
    const scopeType = grant.scope_type || '';
    if (scopeTypes && !scopeTypes.includes(scopeType)) return;
    if (!groups.has(scopeType)) groups.set(scopeType, []);
    groups.get(scopeType).push(grant);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => scopeRank(a) - scopeRank(b) || a.localeCompare(b))
    .map(([scopeType, items]) => ({
      scopeType,
      label: getScopeTypeLabel(scopeType),
      grants: [...items].sort((a, b) =>
        formatRoleGrant(a).localeCompare(formatRoleGrant(b)),
      ),
    }));
};

/**
 * The text of the Roles column, for export: "Call: Manager · A, Reviewer · B;
 * Organization: Owner · C". With one scope type the group label is left out.
 */
export const formatRoleGrantsText = (
  grants: RoleGrant[] | null | undefined,
  scopeTypes?: string[],
) => {
  const groups = groupRoleGrants(grants, scopeTypes);
  if (!groups.length) return DASH_ESCAPE_CODE;
  const withLabel = !scopeTypes || scopeTypes.length > 1;
  return groups
    .map((group) => {
      const text = group.grants.map(formatRoleGrant).join(', ');
      return withLabel ? `${group.label}: ${text}` : text;
    })
    .join('; ');
};

/**
 * Active roles from the configuration, grouped by scope type, as options of a
 * grouped select.
 */
export const getRoleOptionGroups = (roles: Role[]) => {
  const groups = new Map<string, Role[]>();
  roles
    .filter((role) => role.is_active)
    .forEach((role) => {
      if (!groups.has(role.content_type)) groups.set(role.content_type, []);
      groups.get(role.content_type).push(role);
    });
  return [...groups.entries()]
    .sort(([a], [b]) => scopeRank(a) - scopeRank(b) || a.localeCompare(b))
    .map(([scopeType, items]) => ({
      label: getScopeTypeLabel(scopeType),
      options: [...items].sort((a, b) =>
        (a.description || a.name).localeCompare(b.description || b.name),
      ),
    }));
};

/** Optional per-scope role columns; the first two keep their old column ids. */
export const getRoleScopeColumns = () => [
  {
    id: 'organization_roles',
    scopeType: 'customer',
    title: translate('Organization roles'),
  },
  {
    id: 'project_roles',
    scopeType: 'project',
    title: translate('Project roles'),
  },
  { id: 'call_roles', scopeType: 'call', title: translate('Call roles') },
  {
    id: 'proposal_roles',
    scopeType: 'proposal',
    title: translate('Proposal roles'),
  },
  {
    id: 'offering_roles',
    scopeType: 'offering',
    title: translate('Offering roles'),
  },
];

/**
 * Per-scope role columns shown by default: the call and proposal roles,
 * wherever calls are part of the deployment. A marketplace-only deployment
 * has no calls to hold a role on.
 */
export const getDefaultScopeRoleColumns = () =>
  hasCallVocabulary() ? ['call_roles', 'proposal_roles'] : [];

/** Scopes the Scope filter searches, in the order they are listed. */
export const ROLE_FILTER_SCOPE_TYPES = [
  'call',
  'customer',
  'project',
  'proposal',
  'offering',
] as const;
