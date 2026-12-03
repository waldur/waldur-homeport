/**
 * The backend's approval rule for a VM order, mirrored to tell people ahead
 * of time (waldur_mastermind/marketplace/permissions.py,
 * order_should_not_be_reviewed_by_consumer):
 *
 * - a VM offering is private, so a request skips approval when the person
 *   asking holds ORDER.APPROVE_PRIVATE in the project (or its organisation),
 *   or is staff;
 * - otherwise someone holding ORDER.APPROVE there approves it.
 *
 * Which roles carry those permissions is each deployment's choice, so they
 * are read from the roles, never assumed from role names. The order's own
 * state, after it is placed, stays the final word.
 */

const APPROVE = 'ORDER.APPROVE';
const APPROVE_PRIVATE = 'ORDER.APPROVE_PRIVATE';
/** Start, stop and restart a VM. */
export const MANAGE_POWER = 'OPENSTACK_INSTANCE.MANAGE_POWER';
/** Delete a resource, a VM among them. */
export const TERMINATE = 'RESOURCE.TERMINATE';

interface RoleLike {
  name: string;
  permissions?: string[] | null;
  is_active?: boolean;
}

interface PersonLike {
  user_uuid: string;
  user_full_name?: string | null;
  user_username?: string | null;
  role_name: string;
  expiration_time?: string | null;
}

interface MeLike {
  uuid: string;
  is_staff?: boolean;
  permissions?: Array<{
    role_name: string;
    scope_uuid: string;
    expiration_time?: string | null;
  }>;
}

const current = (expiration?: string | null, now = Date.now()) =>
  !expiration || Date.parse(expiration) > now;

export const approvalRules = ({
  roles,
  people,
  me,
  project,
  now = Date.now(),
}: {
  roles: RoleLike[];
  people: PersonLike[];
  me?: MeLike;
  project: { uuid: string; customer_uuid: string };
  now?: number;
}) => {
  const rolesWith = (permission: string) =>
    new Set(
      roles
        .filter(
          (role) =>
            role.is_active !== false && role.permissions?.includes(permission),
        )
        .map((role) => role.name),
    );
  const approverRoles = rolesWith(APPROVE);
  const skipRoles = rolesWith(APPROVE_PRIVATE);

  const approvers = new Map<string, string>();
  for (const person of people) {
    if (
      approverRoles.has(person.role_name) &&
      current(person.expiration_time, now)
    ) {
      approvers.set(
        person.user_uuid,
        person.user_full_name || person.user_username || '',
      );
    }
  }

  const inThisProject = (scope: string) =>
    scope === project.uuid || scope === project.customer_uuid;
  // Every permission the user holds here, through any role on the project or
  // its organisation.
  const myRoles = new Set(
    (me?.permissions ?? [])
      .filter(
        (permission) =>
          inThisProject(permission.scope_uuid) &&
          current(permission.expiration_time, now),
      )
      .map((permission) => permission.role_name),
  );
  const held = [
    ...new Set(
      roles
        .filter((role) => role.is_active !== false && myRoles.has(role.name))
        .flatMap((role) => role.permissions ?? []),
    ),
  ].sort();
  const skipsApproval = Boolean(
    me?.is_staff || [...myRoles].some((role) => skipRoles.has(role)),
  );

  return {
    /** Names of the people who approve, the current user left out. */
    approverNames: [...approvers.entries()]
      .filter(([uuid]) => uuid !== me?.uuid)
      .map(([, name]) => name)
      .filter(Boolean)
      .sort(),
    /** Whether the current user's own VM requests are created at once. */
    skipsApproval,
    /** The permissions the current user holds in the project. */
    held,
    isStaff: Boolean(me?.is_staff),
  };
};

/** "Ann", "Ann or Bo", "Ann, Bo or Cy"; at most three, then "and N more". */
export const nameList = (names: string[], or: string, more: string) => {
  if (names.length <= 1) return names[0] ?? '';
  const shown = names.slice(0, 3);
  const rest = names.length - shown.length;
  if (rest > 0)
    return `${shown.join(', ')} ${more.replace('{count}', String(rest))}`;
  return `${shown.slice(0, -1).join(', ')} ${or} ${shown[shown.length - 1]}`;
};

/** Whether `rules` let the current user do what `permission` covers. */
export const can = (
  rules: { held: string[]; isStaff: boolean } | undefined,
  permission: string,
) => Boolean(rules && (rules.isStaff || rules.held.includes(permission)));
