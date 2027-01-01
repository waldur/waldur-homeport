import { translate } from 'waldur-i18n-runtime';

/** The names mastermind ships (ROLE_DESCRIPTIONS), to tell a renamed role. */
const SHIPPED_ROLE_NAMES = {
  'CALL.MANAGER': 'Call manager',
  'CALL.REVIEWER': 'Call reviewer',
  'CALL.PANEL_MEMBER': 'Call panel member',
  'OFFERING.MANAGER': 'Offering manager',
  'PROPOSAL.MANAGER': 'Proposal manager',
  'PROPOSAL.ADMIN': 'Proposal administrator',
};

type NamedRole = keyof typeof SHIPPED_ROLE_NAMES;

let roleNameSource: (role: string) => string | undefined = () => undefined;

/**
 * Tells the messages here what the deployment calls a role. The portal reads
 * its cached roles; an app, the user's grants (`useRoleNames`).
 */
export const setRoleNameSource = (
  source: (role: string) => string | undefined,
) => {
  roleNameSource = source;
};

/** The name staff gave the role, or undefined while it keeps its shipped one.
 * For a sentence whose translations inflect the role: it keeps its own
 * wording until the role is renamed. */
export const renamedRole = (role: NamedRole): string | undefined => {
  const name = roleNameSource(role);
  // A role missing from the source may come back as its machine name.
  return !name || name === role || name === SHIPPED_ROLE_NAMES[role]
    ? undefined
    : name;
};

/** The name staff gave the role, or `fallback` while it keeps its shipped
 * one, so the usual wording and its translations stay. */
export const roleLabel = (role: NamedRole, fallback: string): string =>
  renamedRole(role) ?? fallback;

export const callManagerLabel = () =>
  roleLabel('CALL.MANAGER', translate('call manager'));

export const proposalManagerLabel = () =>
  roleLabel('PROPOSAL.MANAGER', translate('proposal manager'));

export const proposalAdministratorLabel = () =>
  roleLabel('PROPOSAL.ADMIN', translate('proposal administrator'));
