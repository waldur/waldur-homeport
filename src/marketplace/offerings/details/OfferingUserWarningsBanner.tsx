import { FC } from 'react';
import type { OfferingUserWarnings, WarningsEnum } from 'waldur-js-client';

import { AlertItem, Badge, Tooltip } from 'waldur-ui';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import {
  ACCOUNT_WARNING_CODES,
  ACCOUNT_WARNINGS,
  MISSING_KINDS,
  OFFERING_WARNINGS,
  RESOURCE_WARNINGS,
  SETUP_WARNING_CODES,
  SEVERITY_BADGE,
} from '@/marketplace/service-providers/offering-users/warnings';

import { countMissing } from './useOfferingUserWarnings';

interface OfferingUserWarningsBannerProps {
  data?: OfferingUserWarnings;
  /** Accounts carrying a warning that is a problem, counted as the
   * dashboards count them. */
  attentionAccounts: number;
  /** The offering's organization: its resources open in the provider view,
   * the only one its provider's roles reach. */
  providerUuid: string;
  /** Warnings the accounts table is filtered by. */
  selected: WarningsEnum[];
  onToggle(code: WarningsEnum): void;
  onShowMissing(): void;
}

const pluralAccounts = (count: number) =>
  count === 1
    ? translate('1 account needs attention')
    : translate('{count} accounts need attention', { count });

/** Whether there is anything for the banner to say. */
const hasOfferingUserWarnings = (data?: OfferingUserWarnings) =>
  Boolean(data) &&
  (ACCOUNT_WARNING_CODES.some((code) => data.account_warnings?.[code] > 0) ||
    data.missing_accounts?.length > 0 ||
    data.hidden_incomplete_profile > 0 ||
    data.resources?.length > 0 ||
    data.offering_warnings?.some(
      (warning) => !SETUP_WARNING_CODES.includes(warning.code),
    ));

/**
 * What needs the provider's attention about the offering's accounts, on top of
 * the Users tab. Each account warning is a chip that filters the table to it;
 * the members missing an account open the Missing view.
 */
export const OfferingUserWarningsBanner: FC<
  OfferingUserWarningsBannerProps
> = ({
  data,
  attentionAccounts,
  providerUuid,
  selected,
  onToggle,
  onShowMissing,
}) => {
  if (!hasOfferingUserWarnings(data)) {
    return null;
  }
  const missing = data.missing_accounts || [];
  const waitingForConsent = missing.filter(
    (row) => row.kind === 'waiting_for_consent',
  ).length;
  const accountCodes = ACCOUNT_WARNING_CODES.filter(
    (code) => data.account_warnings?.[code] > 0,
  );
  // Setup warnings are shown above every tab; the rest belong here.
  const offeringWarnings = (data.offering_warnings || []).filter(
    (warning) => !SETUP_WARNING_CODES.includes(warning.code),
  );
  const missingCount = countMissing(data);
  const needsAttention = attentionAccounts > 0 || missingCount > 0;
  // What is worth knowing but not a chip: one muted paragraph.
  const notes = [
    ...offeringWarnings.map(
      (warning) =>
        OFFERING_WARNINGS[warning.code]?.describe(warning.count) ??
        warning.code,
    ),
    waitingForConsent === 1
      ? translate(
          '1 member without an account is waiting to accept the terms of service.',
        )
      : waitingForConsent > 1
        ? translate(
            '{count} members without an account are waiting to accept the terms of service.',
            { count: waitingForConsent },
          )
        : null,
    data.hidden_incomplete_profile === 1
      ? translate(
          '1 account is hidden because its user has an incomplete profile.',
        )
      : data.hidden_incomplete_profile > 1
        ? translate(
            '{count} accounts are hidden because their users have incomplete profiles.',
            { count: data.hidden_incomplete_profile },
          )
        : null,
  ].filter(Boolean);

  return (
    <AlertItem
      variant={needsAttention ? 'warning' : 'info'}
      type="floating"
      className="mb-4"
      data-testid="offering-user-warnings-banner"
      title={
        attentionAccounts > 0
          ? pluralAccounts(attentionAccounts)
          : missingCount > 0
            ? translate('Members are missing an account')
            : translate('Notes about accounts')
      }
      body={
        <div className="flex flex-col gap-2">
          {(missing.length > 0 || accountCodes.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {missing.length > 0 && (
                <Tooltip
                  label={
                    missingCount > 0
                      ? MISSING_KINDS.missing.help()
                      : MISSING_KINDS.waiting_for_consent.help()
                  }
                >
                  <Badge
                    as="button"
                    variant={missingCount > 0 ? 'danger' : 'neutral'}
                    shape="pill"
                    tone="outline"
                    onClick={onShowMissing}
                    data-testid="offering-user-warning-chip-missing"
                  >
                    {missing.length === 1
                      ? translate('1 member without an account')
                      : translate('{count} members without an account', {
                          count: missing.length,
                        })}
                  </Badge>
                </Tooltip>
              )}
              {accountCodes.map((code) => {
                const warning = ACCOUNT_WARNINGS[code];
                const isSelected = selected.includes(code);
                return (
                  <Tooltip key={code} label={warning.help()}>
                    <Badge
                      as="button"
                      variant={SEVERITY_BADGE[warning.severity]}
                      shape="pill"
                      tone="outline"
                      aria-pressed={isSelected}
                      className={isSelected ? 'ring-2 ring-current' : undefined}
                      onClick={() => onToggle(code)}
                      data-testid={`offering-user-warning-chip-${code}`}
                    >
                      {warning.label()} · {data.account_warnings[code]}
                    </Badge>
                  </Tooltip>
                );
              })}
            </div>
          )}
          {notes.length > 0 && (
            <div className="text-tertiary text-sm">{notes.join(' ')}</div>
          )}
          {data.resources?.length > 0 && (
            <div className="text-tertiary text-sm">
              {translate('Resources whose members are not synced')}:{' '}
              {data.resources.map((resource, index) => (
                <span key={resource.resource_uuid}>
                  {index > 0 && '; '}
                  <Link
                    state="marketplace-provider-resource-details"
                    params={{
                      uuid: providerUuid,
                      resource_uuid: resource.resource_uuid,
                    }}
                  >
                    {resource.resource_name}
                  </Link>{' '}
                  ({resource.project_name}):{' '}
                  {resource.codes.map((code, codeIndex) => (
                    <span key={code}>
                      {codeIndex > 0 && ', '}
                      <Tooltip label={RESOURCE_WARNINGS[code]?.help() ?? code}>
                        <span>{RESOURCE_WARNINGS[code]?.label() ?? code}</span>
                      </Tooltip>
                    </span>
                  ))}
                </span>
              ))}
            </div>
          )}
        </div>
      }
    />
  );
};
