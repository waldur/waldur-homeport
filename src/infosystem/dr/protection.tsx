import { FC, useId } from 'react';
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

import { formatDateTime, formatRelative } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { FieldError } from '@/form/FieldError';
import { translate } from '@/i18n';
import { formatRole } from '@/permissions/utils';

/** The units a duration is entered in, by their suffix. */
const UNITS = [
  { suffix: 'm', seconds: 60 },
  { suffix: 'h', seconds: 3600 },
  { suffix: 'd', seconds: 86400 },
] as const;

type UnitSuffix = (typeof UNITS)[number]['suffix'];

const getUnitLabel = (suffix: UnitSuffix) =>
  ({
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
  const match = /^\s*(\d+)\s*([mhd])\s*$/.exec(value || '');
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
}> = ({ name, label, description }) => {
  const id = useId();
  return (
    <Field<string> name={name}>
      {({ input, meta }) => {
        const parsed = parseDuration(input.value) || {
          amount: '',
          unit: 'h' as UnitSuffix,
        };
        const error =
          (!meta.dirtySinceLastSubmit && meta.submitError) ||
          (meta.touched && meta.error);
        return (
          <FormField controlId={`${id}-amount`} className="mb-4">
            <FormLabel>{label}</FormLabel>
            <div className="flex gap-2">
              <Input
                id={`${id}-amount`}
                className="w-28"
                inputMode="numeric"
                value={parsed.amount}
                aria-invalid={Boolean(error)}
                onChange={(event) =>
                  input.onChange(
                    formatDuration(
                      event.target.value.replace(/\D/g, ''),
                      parsed.unit,
                    ),
                  )
                }
                onBlur={input.onBlur}
              />
              <NativeSelect
                aria-label={translate('Unit of {field}', { field: label })}
                value={parsed.unit}
                fit
                onChange={(event) =>
                  input.onChange(
                    formatDuration(
                      parsed.amount,
                      event.target.value as UnitSuffix,
                    ),
                  )
                }
              >
                {UNITS.map((unit) => (
                  <option key={unit.suffix} value={unit.suffix}>
                    {getUnitLabel(unit.suffix)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {description && <FormText>{description}</FormText>}
            {error && <FieldError error={error} />}
          </FormField>
        );
      }}
    </Field>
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
    withRpo && policy.rpo ? translate('RPO {rpo}', { rpo: policy.rpo }) : null;
  if (status.status === 'stale') {
    return (
      <Badge
        variant="danger"
        title={last}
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
