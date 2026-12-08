import type {
  CodesEnum,
  MissingOfferingUserKindEnum,
  OfferingLevelWarningCodeEnum,
  WarningsEnum,
} from 'waldur-js-client';

import type { BadgeVariant } from 'waldur-ui';

import { translate } from '@/i18n';

// What Waldur knows about an offering's accounts that leaves a member without
// access (waldur/waldur-mastermind#1484). Labels and help are functions so
// that they are translated when shown, not when this module loads.
//
// The help says what to do. It never claims the member has no access on the
// cluster: SLURM adds any team member with a username, whatever the account's
// state, while MUP and Nextcloud add only accounts in OK, so the same warning
// means different things on different backends.

export type WarningSeverity = 'danger' | 'warning' | 'info';

export interface WarningDescription {
  label: () => string;
  help: () => string;
  severity: WarningSeverity;
}

export const SEVERITY_BADGE: Record<WarningSeverity, BadgeVariant> = {
  danger: 'danger',
  warning: 'warning',
  info: 'neutral',
};

export const ACCOUNT_WARNINGS: Record<WarningsEnum, WarningDescription> = {
  no_username: {
    label: () => translate('No username'),
    help: () =>
      translate(
        'The account is OK but has no username, so the site agent cannot provision it. Set a username.',
      ),
    severity: 'danger',
  },
  stuck_creating: {
    label: () => translate('Stuck in creation'),
    help: () =>
      translate(
        'The account has been waiting to be created for longer than expected. Under the service provider username policy, set its username.',
      ),
    severity: 'warning',
  },
  stuck_validation: {
    label: () => translate('Stuck in validation'),
    help: () =>
      translate(
        'The account has been waiting for account linking or additional validation for longer than expected.',
      ),
    severity: 'warning',
  },
  stuck_deleting: {
    label: () => translate('Stuck in deletion'),
    help: () =>
      translate(
        'The account has been waiting to be deleted for longer than expected.',
      ),
    severity: 'warning',
  },
  error: {
    label: () => translate('Failed'),
    help: () =>
      translate(
        'Creating or deleting the account failed. The comment, when set, says why.',
      ),
    severity: 'danger',
  },
  error_without_reason: {
    label: () => translate('No reason reported'),
    help: () =>
      translate(
        'The account failed without a reason. Check the site agent log for the error.',
      ),
    severity: 'danger',
  },
  without_access: {
    label: () => translate('Without access'),
    help: () =>
      translate(
        'The user no longer has a resource of this offering in any of their projects, or their Waldur account is inactive. Unless automatic deletion of offering users is enabled under User management, the account stays until it is removed.',
      ),
    severity: 'warning',
  },
  restricted: {
    label: () => translate('Restricted'),
    help: () =>
      translate(
        'The account is restricted. The site agent ignores role changes for it and does not generate its username.',
      ),
    severity: 'info',
  },
  username_conflict: {
    label: () => translate('Username conflict'),
    help: () =>
      translate(
        'Another person holds the same username at this provider. One of the two must be renamed.',
      ),
    severity: 'danger',
  },
  not_provider_backed: {
    label: () => translate('Not backed by a provider account'),
    help: () =>
      translate(
        "The offering shares the provider's directory, but this account has no provider account. Adopt it into one.",
      ),
    severity: 'info',
  },
  missing_posix_ids: {
    label: () => translate('Missing POSIX IDs'),
    help: () =>
      translate(
        'The offering assigns POSIX IDs, but this account has no UID or primary GID. LDAP-based backends create no account without them.',
      ),
    severity: 'danger',
  },
};

export const ACCOUNT_WARNING_CODES = Object.keys(
  ACCOUNT_WARNINGS,
) as WarningsEnum[];

// The codes that are problems rather than deliberate states, for the
// "needs attention" counts.
export const ATTENTION_WARNING_CODES = ACCOUNT_WARNING_CODES.filter(
  (code) => ACCOUNT_WARNINGS[code].severity !== 'info',
);

export const OFFERING_WARNINGS: Record<
  OfferingLevelWarningCodeEnum,
  WarningDescription & { describe: (count: number) => string }
> = {
  usernames_not_generated: {
    label: () => translate('Usernames not generated'),
    help: () =>
      translate(
        "The offering uses the service provider username policy and accounts have waited too long for their usernames. The site agent's default username backend generates none: set the usernames, or configure one that does, such as LDAP.",
      ),
    describe: (count) =>
      count === 1
        ? translate('1 account is waiting for its username.')
        : translate('{count} accounts are waiting for their usernames.', {
            count,
          }),
    severity: 'warning',
  },
  usernames_disabled: {
    label: () => translate('Usernames disabled'),
    help: () =>
      translate(
        'The offering uses the service provider username policy, but the service provider may not create offering users. The site agent then generates no usernames and skips membership sync.',
      ),
    describe: (count) =>
      count === 0
        ? translate('The site agent cannot create accounts for this offering.')
        : count === 1
          ? translate(
              'The site agent cannot create accounts for this offering: 1 member has none.',
            )
          : translate(
              'The site agent cannot create accounts for this offering: {count} members have none.',
              { count },
            ),
    severity: 'danger',
  },
  agent_disconnected: {
    label: () => translate('Agent disconnected'),
    help: () =>
      translate(
        'The site agent of this offering has not contacted Waldur for over an hour, so the warnings may be out of date. Check that it is running.',
      ),
    // The count is of the agent's integrations (order processing, membership
    // sync, ...), not of agents: one stopped agent stops several of them.
    describe: () =>
      translate(
        'The site agent of this offering has stopped reporting to Waldur.',
      ),
    severity: 'danger',
  },
};

// Offering-level warnings about the setup, shown on every tab of the offering.
export const SETUP_WARNING_CODES: OfferingLevelWarningCodeEnum[] = [
  'usernames_disabled',
  'agent_disconnected',
];

export const RESOURCE_WARNINGS: Record<CodesEnum, WarningDescription> = {
  no_backend_id: {
    label: () => translate('No backend ID'),
    help: () =>
      translate(
        'The resource has no backend ID, so the site agent leaves it out of membership sync.',
      ),
    severity: 'danger',
  },
  member_access_restricted: {
    label: () => translate('Member access restricted'),
    help: () =>
      translate(
        'Member access is restricted on the resource, so its members get no access.',
      ),
    severity: 'info',
  },
  not_synced: {
    label: () => translate('Not synced'),
    help: () =>
      translate(
        'The site agent syncs this offering, but has not synced this resource for longer than expected.',
      ),
    severity: 'warning',
  },
};

export const MISSING_KINDS: Record<
  MissingOfferingUserKindEnum,
  WarningDescription
> = {
  missing: {
    label: () => translate('Missing'),
    help: () =>
      translate(
        'Waldur should have created this account. The last failure, when there is one, says why it did not.',
      ),
    severity: 'danger',
  },
  waiting_for_consent: {
    label: () => translate('Waiting for consent'),
    help: () =>
      translate(
        "The member has not accepted the offering's terms of service yet. Nothing to fix on the provider side.",
      ),
    severity: 'info',
  },
};
