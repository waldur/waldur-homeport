import { FC } from 'react';
import type { WarningsEnum } from 'waldur-js-client';

import { Badge, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';
import { PermissionEnum } from '@/permissions/enums';
import {
  hasPermission,
  hasPermissionOnAnyOfferingOf,
} from '@/permissions/hasPermission';
import { checkIsStaffOrSupport } from '@/workspace/selectors';

import { ACCOUNT_WARNINGS, SEVERITY_BADGE } from './warnings';

const SEVERITY_ORDER = ['danger', 'warning', 'info'];

const severityRank = (code: WarningsEnum) =>
  ACCOUNT_WARNINGS[code]
    ? SEVERITY_ORDER.indexOf(ACCOUNT_WARNINGS[code].severity)
    : SEVERITY_ORDER.length;

const WarningBadge: FC<{ code: WarningsEnum }> = ({ code }) => {
  const warning = ACCOUNT_WARNINGS[code];
  if (!warning) {
    // A code from a newer backend: show it rather than hide it.
    return (
      <Badge variant="neutral" shape="pill" tone="outline">
        {code}
      </Badge>
    );
  }
  return (
    <Tooltip label={warning.help()}>
      <span data-testid={`account-warning-${code}`}>
        <Badge
          variant={SEVERITY_BADGE[warning.severity]}
          shape="pill"
          tone="outline"
        >
          {warning.label()}
        </Badge>
      </span>
    </Tooltip>
  );
};

/**
 * The most serious warning on an offering user, with what to do in its
 * tooltip, and how many more there are: a cell stays one line. The expanded
 * row lists them all.
 */
export const AccountWarningBadges: FC<{ warnings?: WarningsEnum[] }> = ({
  warnings,
}) => {
  if (!warnings?.length) {
    return null;
  }
  const [first, ...rest] = [...warnings].sort(
    (a, b) => severityRank(a) - severityRank(b),
  );
  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <WarningBadge code={first} />
      {rest.length > 0 && (
        <Tooltip
          label={rest
            .map((code) => ACCOUNT_WARNINGS[code]?.label() ?? code)
            .join(', ')}
        >
          <span data-testid="account-warnings-more">
            <Badge variant="neutral" shape="pill" tone="outline">
              +{rest.length}
            </Badge>
          </span>
        </Tooltip>
      )}
    </div>
  );
};

export const exportAccountWarnings = (warnings?: WarningsEnum[]) =>
  (warnings || [])
    .map((code) => ACCOUNT_WARNINGS[code]?.label() ?? code)
    .join(', ');

/** The Warnings column of an offering users table. */
export const getAccountWarningsColumn = () => ({
  title: translate('Warnings'),
  render: ({ row }) => <AccountWarningBadges warnings={row.warnings} />,
  export: (row) => exportAccountWarnings(row.warnings),
  id: 'warnings',
  keys: ['warnings'],
  // Each warning is a short label that reads only whole.
  ellipsis: false,
});

/**
 * Whether the viewer is sent the warnings of these accounts: staff, support
 * and whoever may fix them, i.e. holds OFFERING.UPDATE_USER on the offering
 * or its organization, as the API decides. Anyone else sees no Warnings
 * column and no warning filter rather than empty ones.
 */
export const canSeeAccountWarnings = (
  user,
  { customerId, offeringId }: { customerId?: string; offeringId?: string },
): boolean => {
  if (checkIsStaffOrSupport(user)) {
    return true;
  }
  if (!user || !customerId) {
    return false;
  }
  const permission = PermissionEnum.UPDATE_OFFERING_USER;
  if (hasPermission(user, { permission, customerId, offeringId })) {
    return true;
  }
  // The provider-wide list: an offering manager sees the accounts of the
  // offerings they manage.
  return (
    !offeringId && hasPermissionOnAnyOfferingOf(user, customerId, permission)
  );
};
