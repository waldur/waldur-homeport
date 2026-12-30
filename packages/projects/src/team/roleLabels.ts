import { translate } from 'waldur-i18n-runtime';

import { TeamRole } from './roles';

const ROLE_TYPE_LABELS: Record<string, () => string> = {
  customer: () => translate('Organization'),
  project: () => translate('Project'),
  offering: () => translate('Offering'),
  call: () => translate('Call'),
  proposal: () => translate('Proposal'),
  infosystem: () => translate('Infosystem'),
  service_provider: () => translate('Service provider organization'),
  call_organizer: () => translate('Call managing organization'),
  global: () => translate('Site-wide'),
};

/** What kind of thing a role is held on, in words. */
export const formatRoleType = (contentType: string): string =>
  ROLE_TYPE_LABELS[contentType]?.() || contentType;

/** Narrow an arbitrary role array to the active roles of the given types. */
export const filterRolesByType = <T extends TeamRole>(
  roles: T[],
  types: string[],
): T[] =>
  roles
    .filter((role) => types.includes(role.content_type) && role.is_active)
    .sort((a, b) => a.content_type.localeCompare(b.content_type));

// Names are unique only within a scope type, so key by uuid when there is one;
// a held role rebuilt from a permission (getHeldRole) has only its name.
const getRoleKey = (role: Pick<TeamRole, 'uuid' | 'name'>) =>
  role.uuid ?? role.name;

/**
 * Short qualifiers telling apart roles that share a display name within one
 * list, keyed by role uuid (or name, without one). Only colliding roles get one:
 * the scope type when the collision spans scopes, and the owning organization
 * (or "Custom role") for a non-system role such as an organization's copy of a
 * system role. The machine name is the last resort, used only when those still
 * leave two roles alike.
 * Pass the result to formatRoleLabel.
 */
export const getRoleQualifiers = (roles: TeamRole[]): Map<string, string> => {
  const groups = new Map<string, TeamRole[]>();
  for (const role of roles) {
    const label = role.description || role.name;
    groups.set(label, [...(groups.get(label) ?? []), role]);
  }
  const qualifiers = new Map<string, string>();
  for (const [label, group] of groups) {
    if (group.length < 2) continue;
    // A role of unknown scope (a held role rebuilt from a rule) tells nothing
    // apart, so it must not make the collision look like it spans scopes.
    const spansScopes =
      new Set(group.map((role) => role.content_type).filter(Boolean)).size > 1;
    const candidates = group.map((role) =>
      [
        spansScopes && role.content_type && formatRoleType(role.content_type),
        role.is_system_role === false &&
          (role.customer_name || translate('Custom role')),
      ]
        .filter(Boolean)
        .join(', '),
    );
    group.forEach((role, index) => {
      const clashes = candidates.some(
        (candidate, other) =>
          other !== index && candidate === candidates[index],
      );
      const qualifier = [
        candidates[index],
        clashes && role.name !== label && role.name,
      ]
        .filter(Boolean)
        .join(', ');
      if (qualifier) {
        qualifiers.set(getRoleKey(role), qualifier);
      }
    });
  }
  return qualifiers;
};

/** The qualifier getRoleQualifiers assigned to this role, if any. */
export const getRoleQualifier = (
  role: Pick<TeamRole, 'uuid' | 'name'>,
  qualifiers?: Map<string, string>,
) => qualifiers?.get(getRoleKey(role));

/**
 * Dropdown label for a role: the human description, followed by its qualifier
 * from getRoleQualifiers when another role in the same list reads the same.
 */
export const formatRoleLabel = (
  role: Pick<TeamRole, 'uuid' | 'name' | 'description'>,
  qualifiers?: Map<string, string>,
) => {
  const label = role.description || role.name;
  const qualifier = getRoleQualifier(role, qualifiers);
  return qualifier ? `${label} (${qualifier})` : label;
};
