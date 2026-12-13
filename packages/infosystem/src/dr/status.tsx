import { FC } from 'react';
import {
  formatDateTime,
  formatDurationSeconds,
  formatRelative,
  translate,
} from 'waldur-i18n-runtime';
import type {
  DrCheckVerdictEnum,
  DrPolicy,
  DrValidationVerdictEnum,
} from 'waldur-js-client';
import { Badge, BadgeVariant } from 'waldur-ui';

/** The units a duration is entered in, by their suffix. */
export const UNITS = [
  { suffix: 's', seconds: 1 },
  { suffix: 'm', seconds: 60 },
  { suffix: 'h', seconds: 3600 },
  { suffix: 'd', seconds: 86400 },
] as const;

export type UnitSuffix = (typeof UNITS)[number]['suffix'];

/**
 * A duration as the API reads it back ("30m", "4h", "2d"), split into the
 * number and the unit the field shows; null when there is none. A value in
 * seconds is shown in the largest unit that divides it.
 */
export const parseDuration = (
  value: string | null | undefined,
  seconds?: number | null,
): { amount: string; unit: UnitSuffix } | null => {
  const match = /^\s*(\d+)\s*([smhd])\s*$/.exec(value || '');
  if (match) return { amount: match[1], unit: match[2] as UnitSuffix };
  const total = seconds ?? (/^\d+$/.test(value || '') ? Number(value) : null);
  if (!total) return null;
  const unit =
    [...UNITS].reverse().find((item) => total % item.seconds === 0) || UNITS[0];
  return {
    amount: String(Math.round(total / unit.seconds)),
    unit: unit.suffix,
  };
};

/**
 * An RPO or RTO as the API writes it ("30m", "4h", "1d") in the UI's
 * language: "1 day", "8 hours"; "1 Tag", "8 Stunden". The value itself
 * stays as it is; anything that is not a duration shows unchanged.
 */
export const formatObjective = (value: string | null | undefined) => {
  const parsed = parseDuration(value);
  if (!parsed) return value;
  const size = UNITS.find((item) => item.suffix === parsed.unit).seconds;
  return formatDurationSeconds(Number(parsed.amount) * size, 'long');
};

// These badges say a sentence, not a word: let it wrap inside a narrow card
// instead of running past its edge.
const WRAP = 'whitespace-normal justify-start text-start';

/**
 * How fresh the newest backup is against the RPO: "Last backup 12 minutes
 * ago · RPO 4h" in green, in red with the moment the RPO was exceeded when it
 * is stale, and neutral while no RPO is declared.
 */
export const ProtectionStatusBadge: FC<{
  policy: DrPolicy;
  /** Leave the RPO out, where a badge of its own says it. */
  withRpo?: boolean;
}> = ({ policy, withRpo = true }) => {
  const status = policy.protection_status;
  if (!status) return null;
  const last = status.last_backup_at
    ? translate('Last backup {when}', {
        when: formatRelative(status.last_backup_at),
      })
    : translate('No backup yet');
  const rpo =
    withRpo && policy.rpo
      ? translate('RPO {rpo}', { rpo: formatObjective(policy.rpo) })
      : null;
  if (status.status === 'stale') {
    return (
      <Badge
        variant="danger"
        tooltip={last}
        className={WRAP}
        data-testid="dr-protection-status"
        data-state="stale"
      >
        {[
          status.rpo_breached_since
            ? translate('RPO exceeded since {when}', {
                when: formatDateTime(status.rpo_breached_since),
              })
            : translate('RPO exceeded'),
          rpo,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Badge>
    );
  }
  return (
    <Badge
      variant={status.status === 'ok' ? 'success' : 'neutral'}
      className={WRAP}
      data-testid="dr-protection-status"
      data-state={status.status}
    >
      {[
        last,
        rpo || (withRpo || !policy.rpo ? translate('no RPO declared') : null),
      ]
        .filter(Boolean)
        .join(' · ')}
    </Badge>
  );
};

const VERDICT_VARIANTS: Record<string, BadgeVariant> = {
  passed: 'success',
  failed: 'danger',
  inconclusive: 'warning',
  skipped: 'neutral',
};

export const getVerdictLabel = (
  verdict: DrValidationVerdictEnum | DrCheckVerdictEnum | string,
) =>
  ({
    passed: translate('Passed'),
    failed: translate('Failed'),
    inconclusive: translate('Inconclusive'),
    skipped: translate('Skipped'),
  })[verdict] ?? verdict;

export const VerdictBadge: FC<{ verdict: string }> = ({ verdict }) => (
  <Badge variant={VERDICT_VARIANTS[verdict] || 'neutral'}>
    {getVerdictLabel(verdict)}
  </Badge>
);

/** "Last validation passed · 2 days ago", red when it did not pass. */
export const LastValidationBadge: FC<{ policy: DrPolicy }> = ({ policy }) => {
  const last = policy.last_validation;
  if (!last) {
    return (
      <Badge
        variant="neutral"
        className={WRAP}
        data-testid="dr-last-validation"
      >
        {translate('Not validated yet')}
      </Badge>
    );
  }
  const text = [
    translate('Last validation {verdict}', {
      verdict: getVerdictLabel(last.verdict).toLowerCase(),
    }),
    last.finished_at && formatRelative(last.finished_at),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Badge
      // Failed and inconclusive alike: neither shows the system recovers.
      variant={last.verdict === 'passed' ? 'success' : 'danger'}
      className={WRAP}
      data-testid="dr-last-validation"
      data-state={last.verdict}
    >
      {text}
    </Badge>
  );
};
