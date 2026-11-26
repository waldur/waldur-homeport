import { FC, useId, useState } from 'react';
import { Field } from 'react-final-form';
import type { DrPolicy, DrService } from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  FormField,
  FormLabel,
  FormText,
  Input,
  NativeSelect,
} from 'waldur-ui';

import {
  formatDateTime,
  formatDurationSeconds,
  formatRelative,
} from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { FieldError } from '@/form/FieldError';
import { translate } from '@/i18n';
import { formatRole } from '@/permissions/utils';

/** The units a duration is entered in, by their suffix. */
const UNITS = [
  { suffix: 's', seconds: 1 },
  { suffix: 'm', seconds: 60 },
  { suffix: 'h', seconds: 3600 },
  { suffix: 'd', seconds: 86400 },
] as const;

type UnitSuffix = (typeof UNITS)[number]['suffix'];

const getUnitLabel = (suffix: UnitSuffix) =>
  ({
    s: translate('seconds'),
    m: translate('minutes'),
    h: translate('hours'),
    d: translate('days'),
  })[suffix];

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

/** "4h" from 4 and hours; empty for no amount. */
export const formatDuration = (amount: string, unit: UnitSuffix) =>
  amount.trim() ? `${amount.trim()}${unit}` : '';

/**
 * A duration entered as a number and a unit, saved as the API takes it
 * ("4h"). Empty means none. The API's refusal is shown on the field.
 */
export const DurationField: FC<{
  name: string;
  label: string;
  description?: string;
}> = ({ name, label, description }) => (
  <Field<string> name={name}>
    {({ input, meta }) => (
      <DurationInput
        label={label}
        description={description}
        value={input.value}
        onChange={input.onChange}
        onBlur={input.onBlur}
        error={
          (!meta.dirtySinceLastSubmit && meta.submitError) ||
          (meta.touched && meta.error)
        }
      />
    )}
  </Field>
);

const DurationInput: FC<{
  label: string;
  description?: string;
  value: string;
  onChange(value: string): void;
  onBlur(): void;
  error?: string;
}> = ({ label, description, value, onChange, onBlur, error }) => {
  const id = useId();
  const parsed = parseDuration(value);
  // The unit is the field's own while the amount is empty: an empty value
  // has none to read it back from.
  const [chosenUnit, setChosenUnit] = useState<UnitSuffix>(parsed?.unit || 'h');
  const unit = parsed?.unit || chosenUnit;
  const amount = parsed?.amount || '';
  return (
    <FormField controlId={`${id}-amount`} className="mb-4">
      <FormLabel>{label}</FormLabel>
      <div className="flex gap-2">
        <Input
          id={`${id}-amount`}
          className="w-28"
          inputMode="numeric"
          value={amount}
          aria-invalid={Boolean(error)}
          onChange={(event) =>
            onChange(
              formatDuration(event.target.value.replace(/\D/g, ''), unit),
            )
          }
          onBlur={onBlur}
        />
        <NativeSelect
          aria-label={translate('Unit of {field}', { field: label })}
          value={unit}
          fit
          onChange={(event) => {
            const next = event.target.value as UnitSuffix;
            setChosenUnit(next);
            onChange(formatDuration(amount, next));
          }}
        >
          {UNITS.map((item) => (
            <option key={item.suffix} value={item.suffix}>
              {getUnitLabel(item.suffix)}
            </option>
          ))}
        </NativeSelect>
      </div>
      {description && <FormText>{description}</FormText>}
      {error && <FieldError error={error} />}
    </FormField>
  );
};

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

/**
 * The accounts that run the infosystem's DR operations, from its team, and
 * when each last reported. An agent executor without one cannot back up:
 * the backend refuses, so the Team tab is pointed at.
 */
export const DrServicesSummary: FC<{
  policy: DrPolicy;
  infosystemUuid: string;
  canManageTeam: boolean;
}> = ({ policy, infosystemUuid, canManageTeam }) => {
  const services: DrService[] = policy.dr_services || [];
  if (!services.length) {
    return policy.executor === 'agent' ? (
      <AlertItem
        variant="warning"
        className="mt-4"
        data-testid="dr-no-service"
        title={translate(
          'No DR service is in the infosystem team, so the agent cannot take a backup.',
        )}
        body={
          canManageTeam ? (
            <Link
              state="infosystem.manage"
              params={{ infosystem_uuid: infosystemUuid, tab: 'team' }}
            >
              {translate('Add the agent account with the DR service role')}
            </Link>
          ) : (
            translate('Ask a manager of the infosystem to add one.')
          )
        }
      />
    ) : null;
  }
  return (
    <ul
      className="mb-0 flex list-none flex-col gap-1 ps-0"
      data-testid="dr-services"
    >
      {services.map((service) => (
        <li
          key={service.uuid}
          className="flex flex-wrap items-baseline gap-x-2"
        >
          <span className="font-medium text-primary">{service.name}</span>
          <span className="text-sm text-tertiary">
            {formatRole(service.role)}
          </span>
          <span className="text-sm text-tertiary">
            {service.last_seen
              ? translate('last seen {when}', {
                  when: formatRelative(service.last_seen),
                })
              : translate('not seen yet')}
          </span>
        </li>
      ))}
    </ul>
  );
};
